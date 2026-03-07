"use client";

import { useState, useEffect } from "react";
import { collection, getDocs, doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { Hotel } from "@/types";
import toast from "react-hot-toast";

export default function SettingsTab() {
  const { user } = useAuth();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState("");

  const [nameEn, setNameEn] = useState("");
  const [nameJa, setNameJa] = useState("");
  const [address, setAddress] = useState("");
  const [features, setFeatures] = useState<string[]>([""]);
  const [hotelFacts, setHotelFacts] = useState<string[]>([]);
  const [replyRule, setReplyRule] = useState("");
  const [replyExample, setReplyExample] = useState("");
  const [replyExampleJa, setReplyExampleJa] = useState("");

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getDocs(collection(db, "hotels")).then((snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Hotel));
      setHotels(data);
      const defaultId = user?.hotelId ?? data[0]?.id ?? "";
      setSelectedHotelId(defaultId);
    });
  }, [user]);

  useEffect(() => {
    const hotel = hotels.find((h) => h.id === selectedHotelId);
    if (!hotel) return;
    setNameEn(hotel.nameEn ?? "");
    setNameJa(hotel.nameJa ?? "");
    setAddress(hotel.address ?? "");
    setFeatures(hotel.features?.length ? hotel.features : [""]);
    setHotelFacts(hotel.hotelFacts?.length ? hotel.hotelFacts : []);
    setReplyRule(hotel.replyRule ?? "");
    setReplyExample(hotel.replyExample ?? "");
    setReplyExampleJa(hotel.replyExampleJa ?? "");
  }, [selectedHotelId, hotels]);

  if (user?.role !== "manager") {
    return (
      <div className="text-sm text-gray-400 py-16 text-center">
        You don&apos;t have permission to access this page.
      </div>
    );
  }

  const handleFeatureChange = (index: number, value: string) => {
    setFeatures((prev) => prev.map((f, i) => (i === index ? value : f)));
  };

  const handleAddFeature = () => {
    setFeatures((prev) => [...prev, ""]);
  };

  const handleRemoveFeature = (index: number) => {
    setFeatures((prev) => prev.filter((_, i) => i !== index));
  };

  const canSave =
    !!nameEn.trim() &&
    !!nameJa.trim() &&
    !!address.trim() &&
    features.some((f) => f.trim()) &&
    !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, "hotels", selectedHotelId), {
        nameEn: nameEn.trim(),
        nameJa: nameJa.trim(),
        address: address.trim(),
        features: features.filter((f) => f.trim()),
        hotelFacts: hotelFacts.filter((f) => f.trim()),
        replyRule: replyRule.trim(),
        replyExample: replyExample.trim(),
        replyExampleJa: replyExampleJa.trim(),
        updatedAt: serverTimestamp(),
      });
      // Update local state
      setHotels((prev) =>
        prev.map((h) =>
          h.id === selectedHotelId
            ? { ...h, nameEn: nameEn.trim(), nameJa: nameJa.trim(), address: address.trim(), features: features.filter((f) => f.trim()), hotelFacts: hotelFacts.filter((f) => f.trim()), replyRule: replyRule.trim(), replyExample: replyExample.trim(), replyExampleJa: replyExampleJa.trim() }
            : h
        )
      );

      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch {
      toast.error("Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6 pb-16">
      {/* Hotel selector */}
      <div className="flex gap-2">
        {hotels.map((hotel) => (
          <button
            key={hotel.id}
            onClick={() => setSelectedHotelId(hotel.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              selectedHotelId === hotel.id
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-gray-700 border-gray-300 hover:border-blue-400"
            }`}
          >
            {hotel.nameEn}
          </button>
        ))}
      </div>

      {/* Hotel Information */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <h2 className="text-base font-semibold text-gray-900">Hotel Information</h2>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Hotel Name (English) <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Hotel Name (Japanese) <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={nameJa}
            onChange={(e) => setNameJa(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Address <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Key Features <span className="text-red-500">*</span>
          </label>
          <div className="space-y-2">
            {features.map((feature, index) => (
              <div key={index} className="flex gap-2">
                <input
                  type="text"
                  value={feature}
                  onChange={(e) => handleFeatureChange(index, e.target.value)}
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder={`Feature ${index + 1}`}
                />
                <button
                  onClick={() => handleRemoveFeature(index)}
                  disabled={features.length === 1}
                  className="px-3 py-2 text-gray-400 hover:text-red-500 disabled:opacity-30 transition-colors"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={handleAddFeature}
            className="mt-2 text-sm text-blue-600 hover:underline"
          >
            + Add feature
          </button>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Hotel Facts
          </label>
          <div className="space-y-2">
            {hotelFacts.map((fact, index) => (
              <div key={index} className="flex gap-2">
                <input
                  type="text"
                  value={fact}
                  onChange={(e) =>
                    setHotelFacts((prev) =>
                      prev.map((f, i) => (i === index ? e.target.value : f))
                    )
                  }
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder={`Fact ${index + 1}`}
                />
                <button
                  onClick={() =>
                    setHotelFacts((prev) => prev.filter((_, i) => i !== index))
                  }
                  className="px-3 py-2 text-gray-400 hover:text-red-500 transition-colors"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={() => setHotelFacts((prev) => [...prev, ""])}
            className="mt-2 text-sm text-blue-600 hover:underline"
          >
            + Add fact
          </button>
        </div>
      </div>

      {/* Reply Rules */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-3">
        <h2 className="text-base font-semibold text-gray-900">Reply Rules</h2>
        <textarea
          value={replyRule}
          onChange={(e) => setReplyRule(e.target.value)}
          rows={8}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          placeholder="Enter reply rules..."
        />
      </div>

      {/* Example Replies */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <h2 className="text-base font-semibold text-gray-900">Example Replies</h2>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">English</label>
          <textarea
            value={replyExample}
            onChange={(e) => setReplyExample(e.target.value)}
            rows={8}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            placeholder="Enter example reply in English..."
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Japanese</label>
          <textarea
            value={replyExampleJa}
            onChange={(e) => setReplyExampleJa(e.target.value)}
            rows={8}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            placeholder="Enter example reply in Japanese..."
          />
        </div>
      </div>

      {/* Save button */}
      <button
        onClick={handleSave}
        disabled={!canSave}
        className={`px-8 py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 ${
          saved
            ? "bg-green-600 text-white"
            : "bg-blue-600 text-white hover:bg-blue-700"
        }`}
      >
        {saved ? "Saved!" : saving ? "Saving..." : "Save"}
      </button>
    </div>
  );
}
