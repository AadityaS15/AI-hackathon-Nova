"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, ArrowRight } from "lucide-react";
import { PIPELINE_STAGES } from "@/lib/utils";
import { PriorityBadge } from "./Badge";

interface PipelineCard {
  id: string;
  studentCode: string;
  fullName: string;
  city: string;
  programInterest: string;
  phoneMasked: string;
  stage: string;
  priority: string;
  leadScore: number;
  assignedTo: { name: string } | null;
}

export function PipelineBoardClient({ initialItems }: { initialItems: PipelineCard[] }) {
  const [items, setItems] = useState<PipelineCard[]>(initialItems);
  const [movingId, setMovingId] = useState<string | null>(null);

  const moveStage = async (id: string, nextStage: string) => {
    setMovingId(id);
    try {
      const res = await fetch(`/api/students/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stage: nextStage }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((it) => (it.id === id ? { ...it, stage: nextStage } : it)));
      }
    } finally {
      setMovingId(null);
    }
  };

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {PIPELINE_STAGES.map((stage, idx) => {
        const colItems = items.filter((it) => it.stage === stage.key);
        const nextStage = PIPELINE_STAGES[idx + 1];
        return (
          <div
            key={stage.key}
            className="w-72 shrink-0 rounded-2xl border border-slate-200 bg-slate-100/70 flex flex-col max-h-[76vh]"
          >
            <div className="px-3.5 py-3 border-b border-slate-200/80 flex items-center justify-between bg-white rounded-t-2xl">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${stage.dot}`} />
                <span className="text-xs font-bold text-slate-900">{stage.label}</span>
              </div>
              <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">
                {colItems.length}
              </span>
            </div>

            <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
              {colItems.map((card) => (
                <div
                  key={card.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/students/${card.id}`}
                      className="text-xs font-bold text-slate-900 hover:text-indigo-700 leading-snug"
                    >
                      {card.fullName}
                    </Link>
                    <PriorityBadge priority={card.priority} />
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{card.programInterest}</div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Lock className="h-2.5 w-2.5 text-emerald-600" />
                      {card.phoneMasked}
                    </span>
                    <span>Score {card.leadScore}</span>
                  </div>
                  <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px]">
                    <span className="text-slate-400 truncate max-w-[120px]">
                      {card.assignedTo?.name ?? "Unassigned"}
                    </span>
                    {nextStage && stage.key !== "ENROLLED" && (
                      <button
                        disabled={movingId === card.id}
                        onClick={() => moveStage(card.id, nextStage.key)}
                        className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer disabled:opacity-50"
                      >
                        {nextStage.label} <ArrowRight className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {colItems.length === 0 && (
                <div className="py-8 text-center text-[11px] text-slate-400">No leads here</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
