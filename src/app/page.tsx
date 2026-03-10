"use client";

import { useState, useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Conversation = {
  id: string;
  title: string | null;
  updatedAt: string;
};

type Message = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
};

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [injectedMemories, setInjectedMemories] = useState<string[]>([]);

  // Load conversations on mount
  useEffect(() => {
    fetch("/api/conversations")
      .then((res) => res.json())
      .then(setConversations);
  }, []);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!activeConvId) return;
    fetch(`/api/conversations/${activeConvId}`)
      .then((res) => res.json())
      .then((data) => setMessages(data.messages || []));
  }, [activeConvId]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function createConversation() {
    const res = await fetch("/api/conversations", { method: "POST" });
    const conv = await res.json();
    setConversations((prev) => [conv, ...prev]);
    setActiveConvId(conv.id);
    setMessages([]);
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || !activeConvId || loading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "USER",
      content: input,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    const res = await fetch(`/api/conversations/${activeConvId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: userMessage.content }),
    });

    const memoriesHeader = res.headers.get("X-Injected-Memories");
    setInjectedMemories(memoriesHeader ? JSON.parse(memoriesHeader) : []);

    // Read streaming response
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    const assistantMessage: Message = {
      id: (Date.now() + 1).toString(),
      role: "ASSISTANT",
      content: "",
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, assistantMessage]);

    let fullText = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      fullText += decoder.decode(value, { stream: true });
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessage.id ? { ...msg, content: fullText } : msg,
        ),
      );
    }

    setLoading(false);
    const convRes = await fetch("/api/conversations");
    const updatedConvs = await convRes.json();
    setConversations(updatedConvs);
  }

  return (
    <div className="flex h-screen bg-gray-900 text-white">
      {/* Sidebar */}
      <div className="w-64 border-r border-gray-700 flex flex-col">
        <button
          onClick={createConversation}
          className="m-4 p-2 bg-blue-600 rounded hover:bg-blue-700"
        >
          New Chat
        </button>
        <a
          href="/memories"
          className="mx-4 mb-2 p-2 text-center text-sm text-gray-400 hover:text-white border border-gray-700 rounded"
        >
          View Memories
        </a>

        <div className="flex-1 overflow-y-auto">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => setActiveConvId(conv.id)}
              className={`w-full text-left p-3 hover:bg-gray-800 ${
                activeConvId === conv.id ? "bg-gray-800" : ""
              }`}
            >
              {conv.title || "New conversation"}
            </button>
          ))}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col">
        {activeConvId ? (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`max-w-2xl ${
                    msg.role === "USER" ? "ml-auto" : "mr-auto"
                  }`}
                >
                  <div
                    className={`p-3 rounded-lg ${
                      msg.role === "USER" ? "bg-blue-600" : "bg-gray-700"
                    }`}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {msg.content}
                    </ReactMarkdown>
                  </div>
                </div>
              ))}
              {loading &&
                messages[messages.length - 1]?.role !== "ASSISTANT" && (
                  <div className="mr-auto">
                    <div className="p-3 rounded-lg bg-gray-700 text-gray-400">
                      <span className="inline-flex gap-1">
                        <span className="animate-pulse">●</span>
                        <span className="animate-pulse [animation-delay:0.2s]">
                          ●
                        </span>
                        <span className="animate-pulse [animation-delay:0.4s]">
                          ●
                        </span>
                      </span>
                    </div>
                  </div>
                )}
              <div ref={messagesEndRef} />
              {injectedMemories.length > 0 && (
                <div className="px-4 py-2">
                  <p className="text-xs text-gray-500 mb-1">
                    Memories used this turn:
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {injectedMemories.map((m, i) => (
                      <span
                        key={i}
                        className="text-xs px-2 py-0.5 bg-gray-800 rounded text-gray-400"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <form
              onSubmit={sendMessage}
              className="p-4 border-t border-gray-700"
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 p-2 rounded bg-gray-800 border border-gray-600 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            Select or create a conversation to start chatting
          </div>
        )}
      </div>
    </div>
  );
}
