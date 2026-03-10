"use client";

import { useState, useEffect } from "react";

type Memory = {
  id: string;
  text: string;
  tag: string | null;
  sourceConvId: string | null;
  createdAt: string;
};

export default function MemoriesPage() {
  const [memories, setMemories] = useState<Memory[]>([]);

  useEffect(() => {
    fetch("/api/memories")
      .then((res) => res.json())
      .then(setMemories);
  }, []);

  async function deleteMemory(id: string) {
    await fetch(`/api/memories/${id}`, { method: "DELETE" });
    setMemories((prev) => prev.filter((m) => m.id !== id));
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Memories</h1>
          <a href="/" className="text-blue-400 hover:text-blue-300">
            Back to Chat
          </a>
        </div>

        {memories.length === 0 ? (
          <p className="text-gray-500">No memories stored yet.</p>
        ) : (
          <div className="space-y-3">
            {memories.map((memory) => (
              <div
                key={memory.id}
                className="p-4 bg-gray-800 rounded-lg flex items-start justify-between gap-4"
              >
                <div>
                  <p>{memory.text}</p>
                  <p className="text-sm text-gray-500 mt-1">
                    {new Date(memory.createdAt).toLocaleDateString()}
                    {memory.tag && (
                      <span className="ml-2 px-2 py-0.5 bg-gray-700 rounded text-xs">
                        {memory.tag}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => deleteMemory(memory.id)}
                  className="text-red-400 hover:text-red-300 text-sm shrink-0"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
