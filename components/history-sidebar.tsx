"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { MeetingSummary } from "@/types";

interface HistorySidebarProps {
  onSelect: (summary: MeetingSummary) => void;
  refreshTrigger: number;
}

export default function HistorySidebar({ onSelect, refreshTrigger }: HistorySidebarProps) {
  const [summaries, setSummaries] = useState<MeetingSummary[]>([]);
  const [isConfigured, setIsConfigured] = useState(true);

  useEffect(() => {
    fetchSummaries();
  }, [refreshTrigger]);

  const fetchSummaries = async () => {
    try {
      const { data, error } = await supabase
        .from("summaries")
        .select("id, title, transcript_preview, summary_markdown, action_items, created_at")
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) {
        setIsConfigured(false);
        return;
      }

      setSummaries(data || []);
    } catch {
      setIsConfigured(false);
    }
  };

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">History</CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[calc(100vh-280px)]">
          {!isConfigured && (
            <p className="text-xs text-muted-foreground px-1">
              Connect Supabase to save and view past summaries. Add your credentials to .env.local.
            </p>
          )}
          {isConfigured && summaries.length === 0 && (
            <p className="text-xs text-muted-foreground px-1">
              No summaries yet. Generate one to see it here.
            </p>
          )}
          {summaries.map((summary, index) => (
            <div key={summary.id}>
              {index > 0 && <Separator className="my-2" />}
              <button
                onClick={() => onSelect(summary)}
                className="w-full text-left p-2 rounded-md hover:bg-accent transition-colors"
              >
                <p className="text-sm font-medium truncate">{summary.title}</p>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                  {summary.transcript_preview}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {new Date(summary.created_at).toLocaleDateString()}
                </p>
              </button>
            </div>
          ))}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
