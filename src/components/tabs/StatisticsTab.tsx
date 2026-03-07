"use client";

import { useState, useEffect } from "react";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
  startAfter,
  Timestamp,
  QueryConstraint,
  QueryDocumentSnapshot,
  DocumentData,
  getAggregateFromServer,
  count,
  average,
} from "firebase/firestore";
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { Hotel, Review, OTA, WeeklyData } from "@/types";

const OTA_OPTIONS: OTA[] = [
  "Booking.com",
  "Agoda",
  "Expedia",
  "Trip.com",
  "Google Map",
  "Other",
];

// 今日の4ヶ月前を含む最初の日曜日
function getChartStartDate(): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - 4);
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatMMDD(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${m}/${d}`;
}

function buildWeeklyData(reviews: Review[], startDate: Date): WeeklyData[] {
  const weekMap = new Map<
    string,
    { low: number; mid: number; high: number; ratings: number[] }
  >();

  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const cur = new Date(startDate);

  while (cur <= today) {
    weekMap.set(formatMMDD(cur), { low: 0, mid: 0, high: 0, ratings: [] });
    cur.setDate(cur.getDate() + 7);
  }

  for (const review of reviews) {
    if (review.isInhouse === true || review.rating == null || !review.reviewDate)
      continue;
    const d = review.reviewDate.toDate();
    d.setDate(d.getDate() - d.getDay());
    d.setHours(0, 0, 0, 0);
    const key = formatMMDD(d);
    if (!weekMap.has(key)) continue;
    const w = weekMap.get(key)!;
    const r = review.rating;
    if (r <= 7.0) w.low++;
    else if (r <= 8.0) w.mid++;
    else w.high++;
    w.ratings.push(r);
  }

  return Array.from(weekMap.entries()).map(([weekStart, w]) => ({
    weekStart,
    low: w.low,
    mid: w.mid,
    high: w.high,
    avgRating:
      w.ratings.length > 0
        ? Math.round(
            (w.ratings.reduce((a, b) => a + b, 0) / w.ratings.length) * 10
          ) / 10
        : null,
  }));
}

function formatDate(ts: Timestamp): string {
  return ts.toDate().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function RatingBadge({ rating }: { rating: number }) {
  const color =
    rating >= 8.1
      ? "bg-green-100 text-green-800"
      : rating >= 7.1
      ? "bg-yellow-100 text-yellow-800"
      : "bg-red-100 text-red-800";
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${color}`}>
      {rating.toFixed(1)}
    </span>
  );
}

function ratingTextColor(rating: number): string {
  if (rating >= 8.1) return "text-green-600";
  if (rating >= 7.1) return "text-yellow-600";
  return "text-red-600";
}

// ── ReviewRow ─────────────────────────────────────────────────────────────────

interface ReviewRowProps {
  review: Review;
  hotelName: string;
  showOriginal: boolean;
  onToggleOriginal: () => void;
}

function ReviewRow({
  review,
  hotelName,
  showOriginal,
  onToggleOriginal,
}: ReviewRowProps) {
  const displayText = showOriginal
    ? review.reviewText
    : review.reviewTextEn ?? review.reviewText;

  return (
    <div className="border border-gray-100 rounded-xl p-4">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        {review.rating != null && <RatingBadge rating={review.rating} />}
        {review.reviewDate && (
          <span className="text-xs text-gray-400">
            {formatDate(review.reviewDate)}
          </span>
        )}
        <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-medium">
          {hotelName}
        </span>
        <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs">
          {review.ota}
        </span>
        {review.nationality && (
          <span className="text-xs text-gray-500">{review.nationality}</span>
        )}
        {review.guestName && (
          <span className="text-xs text-gray-500">@{review.guestName}</span>
        )}
      </div>
      <p className="text-sm text-gray-700 whitespace-pre-wrap">{displayText}</p>
      <button
        className="text-xs text-blue-500 hover:underline mt-1"
        onClick={onToggleOriginal}
      >
        {showOriginal ? "Show translated" : "Show original"}
      </button>
    </div>
  );
}

// ── StatisticsTab ─────────────────────────────────────────────────────────────

export default function StatisticsTab() {
  const { user } = useAuth();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [hotelsMap, setHotelsMap] = useState<Record<string, Hotel>>({});

  // Chart
  const [chartHotelId, setChartHotelId] = useState("");
  const [chartData, setChartData] = useState<WeeklyData[]>([]);
  const [chartLoading, setChartLoading] = useState(false);

  // Filters
  const [filterHotelId, setFilterHotelId] = useState("all");
  const [filterOta, setFilterOta] = useState("all");
  const [filterRatingMin, setFilterRatingMin] = useState("");
  const [filterRatingMax, setFilterRatingMax] = useState("");
  const [filterNationality, setFilterNationality] = useState("all");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [nationalities, setNationalities] = useState<string[]>([]);

  // Results
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [totalReviews, setTotalReviews] = useState(0);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [listResults, setListResults] = useState<Review[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [showOriginalMap, setShowOriginalMap] = useState<Record<string, boolean>>({});

  // Fetch hotels
  useEffect(() => {
    getDocs(collection(db, "hotels")).then((snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Hotel));
      const map = Object.fromEntries(data.map((h) => [h.id, h]));
      setHotels(data);
      setHotelsMap(map);
      if (user?.hotelId) setChartHotelId(user.hotelId);
    });
  }, [user]);

  // Fetch chart data + extract nationalities
  useEffect(() => {
    if (!chartHotelId) return;
    setChartLoading(true);

    const startDate = getChartStartDate();

    getDocs(
      query(
        collection(db, "reviews"),
        where("hotelId", "==", chartHotelId),
        where("reviewDate", ">=", Timestamp.fromDate(startDate))
      )
    )
      .then((snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Review));
        setChartData(buildWeeklyData(data, startDate));
        const nats = [
          ...new Set(
            data.map((r) => r.nationality).filter(Boolean) as string[]
          ),
        ].sort();
        setNationalities(nats);
      })
      .finally(() => setChartLoading(false));
  }, [chartHotelId]);

  // フィルター条件から Firestore のベースクエリを組み立てる
  const buildBaseQuery = () => {
    const constraints: QueryConstraint[] = [];

    if (filterHotelId === "all") {
      if (hotels.length > 0) {
        constraints.push(where("hotelId", "in", hotels.map((h) => h.id)));
      }
    } else {
      constraints.push(where("hotelId", "==", filterHotelId));
    }

    // rating >= 0 で isInhouse レビューを除外（inhouse は rating フィールドなし）
    const ratingMin = filterRatingMin ? Number(filterRatingMin) : 0;
    constraints.push(where("rating", ">=", ratingMin));
    if (filterRatingMax)
      constraints.push(where("rating", "<=", Number(filterRatingMax)));

    if (filterOta !== "all") constraints.push(where("ota", "==", filterOta));
    if (filterNationality !== "all")
      constraints.push(where("nationality", "==", filterNationality));
    if (filterDateFrom)
      constraints.push(
        where("reviewDate", ">=", Timestamp.fromDate(new Date(filterDateFrom + "T00:00:00Z")))
      );
    if (filterDateTo)
      constraints.push(
        where("reviewDate", "<=", Timestamp.fromDate(new Date(filterDateTo + "T23:59:59Z")))
      );

    return query(collection(db, "reviews"), ...constraints);
  };

  const handleSearch = async () => {
    setSearching(true);
    setSearched(false);
    setListResults([]);
    setLastDoc(null);
    setHasMore(false);
    setShowOriginalMap({});

    try {
      const baseQ = buildBaseQuery();

      // 1. サーバー側集計（1読み取りで total + avgRating を取得）
      const aggResult = await getAggregateFromServer(baseQ, {
        total: count(),
        avgRating: average("rating"),
      });
      const total = aggResult.data().total;
      const avg = aggResult.data().avgRating;
      setTotalReviews(total);
      setAvgRating(avg !== null ? Math.round(avg * 10) / 10 : null);

      // 2. 最初の10件を取得
      // ※ rating >= N と orderBy("reviewDate") の組み合わせには Firestore 複合インデックスが必要
      const listQ = query(baseQ, orderBy("reviewDate", "desc"), limit(10));
      const snap = await getDocs(listQ);
      setListResults(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Review)));
      setLastDoc(snap.docs[snap.docs.length - 1] ?? null);
      setHasMore(snap.docs.length === 10 && total > 10);

      setSearched(true);
    } finally {
      setSearching(false);
    }
  };

  const handleLoadMore = async () => {
    if (!lastDoc) return;
    setLoadingMore(true);
    try {
      const baseQ = buildBaseQuery();
      const nextQ = query(
        baseQ,
        orderBy("reviewDate", "desc"),
        startAfter(lastDoc),
        limit(10)
      );
      const snap = await getDocs(nextQ);
      const next = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Review));
      setListResults((prev) => [...prev, ...next]);
      setLastDoc(snap.docs[snap.docs.length - 1] ?? lastDoc);
      setHasMore(snap.docs.length === 10);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* ── Weekly Chart ── */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-900">
            Weekly Overview
          </h2>
          <div className="flex gap-2">
            {hotels.map((hotel) => (
              <button
                key={hotel.id}
                onClick={() => setChartHotelId(hotel.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                  chartHotelId === hotel.id
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-gray-700 border-gray-300 hover:border-blue-400"
                }`}
              >
                {hotel.nameEn}
              </button>
            ))}
          </div>
        </div>

        {chartLoading ? (
          <div className="h-64 flex items-center justify-center text-sm text-gray-400">
            Loading...
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart
              data={chartData}
              margin={{ top: 5, right: 30, left: 0, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="weekStart" tick={{ fontSize: 11 }} />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fontSize: 11 }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[5, 10]}
                tick={{ fontSize: 11 }}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload) return null;
                  const get = (key: string) =>
                    payload.find((p) => p.dataKey === key)?.value ?? 0;
                  const avg = get("avgRating");
                  return (
                    <div className="bg-white border border-gray-200 rounded-lg p-3 text-xs shadow-sm">
                      <p className="font-medium mb-1">{label}</p>
                      <p className="text-green-600">8.1+: {get("high")}</p>
                      <p className="text-yellow-600">7.1–8.0: {get("mid")}</p>
                      <p className="text-red-500">≤7.0: {get("low")}</p>
                      {avg != null && avg !== 0 && (
                        <p className="text-purple-600 mt-1">
                          Avg: {Number(avg).toFixed(1)}
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: 12 }}
                content={() => (
                  <div className="flex justify-center gap-4 text-xs mt-1">
                    {[
                      { color: "#ef4444", label: "≤7.0" },
                      { color: "#eab308", label: "7.1–8.0" },
                      { color: "#22c55e", label: "8.1+" },
                      { color: "#9333ea", label: "Avg Rating", line: true },
                    ].map(({ color, label, line }) => (
                      <span key={label} className="flex items-center gap-1">
                        {line ? (
                          <span style={{ display: "inline-block", width: 16, height: 2, background: color, verticalAlign: "middle" }} />
                        ) : (
                          <span style={{ display: "inline-block", width: 10, height: 10, background: color, borderRadius: 2 }} />
                        )}
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              />
              <Bar
                yAxisId="left"
                dataKey="low"
                name="≤7.0"
                stackId="a"
                fill="#ef4444"
              />
              <Bar
                yAxisId="left"
                dataKey="mid"
                name="7.1–8.0"
                stackId="a"
                fill="#eab308"
              />
              <Bar
                yAxisId="left"
                dataKey="high"
                name="8.1+"
                stackId="a"
                fill="#22c55e"
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="avgRating"
                name="Avg Rating"
                stroke="#9333ea"
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ── Review List ── */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-4">
          Review List
        </h2>

        {/* Filters */}
        <div className="grid grid-cols-2 gap-4 mb-4">
          {/* Hotel */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Hotel
            </label>
            <div className="flex gap-2 flex-wrap">
              {[{ id: "all", nameEn: "All" }, ...hotels].map((h) => (
                <button
                  key={h.id}
                  onClick={() => setFilterHotelId(h.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    filterHotelId === h.id
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white text-gray-700 border-gray-300 hover:border-blue-400"
                  }`}
                >
                  {h.nameEn}
                </button>
              ))}
            </div>
          </div>

          {/* OTA */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              OTA
            </label>
            <select
              value={filterOta}
              onChange={(e) => setFilterOta(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All</option>
              {OTA_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          {/* Rating range */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Rating Range
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={filterRatingMin}
                onChange={(e) => setFilterRatingMin(e.target.value)}
                placeholder="Min"
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-gray-400 text-sm shrink-0">–</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={filterRatingMax}
                onChange={(e) => setFilterRatingMax(e.target.value)}
                placeholder="Max"
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Nationality */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Nationality
            </label>
            <select
              value={filterNationality}
              onChange={(e) => setFilterNationality(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All</option>
              {nationalities.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          {/* Date from */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Date From
            </label>
            <input
              type="date"
              value={filterDateFrom}
              onChange={(e) => setFilterDateFrom(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Date to */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Date To
            </label>
            <input
              type="date"
              value={filterDateTo}
              onChange={(e) => setFilterDateTo(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex gap-2 mb-6">
          <button
            onClick={handleSearch}
            disabled={searching}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40 transition-colors"
          >
            {searching ? "Searching..." : "Search"}
          </button>
          <button
            onClick={() => {
              setFilterHotelId("all");
              setFilterOta("all");
              setFilterRatingMin("");
              setFilterRatingMax("");
              setFilterNationality("all");
              setFilterDateFrom("");
              setFilterDateTo("");
            }}
            className="px-4 py-2 border border-gray-300 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
          >
            Clear
          </button>
        </div>

        {/* Results */}
        {searched && (
          <>
            {/* Summary */}
            <div className="flex items-center gap-10 mb-6 p-4 bg-gray-50 rounded-xl">
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Total Reviews</p>
                <p className="text-3xl font-bold text-gray-900">
                  {totalReviews}
                </p>
              </div>
              {avgRating !== null && (
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Avg Rating</p>
                  <p
                    className={`text-3xl font-bold ${ratingTextColor(avgRating)}`}
                  >
                    {avgRating.toFixed(1)}
                  </p>
                </div>
              )}
            </div>

            {/* Review rows */}
            {listResults.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">
                No reviews found.
              </p>
            ) : (
              <div className="space-y-3">
                {listResults.map((review) => (
                  <ReviewRow
                    key={review.id}
                    review={review}
                    hotelName={hotelsMap[review.hotelId]?.nameEn ?? review.hotelId}
                    showOriginal={showOriginalMap[review.id] ?? false}
                    onToggleOriginal={() =>
                      setShowOriginalMap((prev) => ({
                        ...prev,
                        [review.id]: !prev[review.id],
                      }))
                    }
                  />
                ))}

                {hasMore && (
                  <button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="w-full py-2 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40 transition-colors"
                  >
                    {loadingMore ? "Loading..." : `Load more (${totalReviews - listResults.length} remaining)`}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
