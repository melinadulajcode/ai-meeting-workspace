"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import ExportButton from "@/components/export-button";

interface SummaryOutputProps {
  summary: string;
  isLoading: boolean;
}

export default function SummaryOutput({ summary, isLoading }: SummaryOutputProps) {
  return (
    <Card className="flex flex-col h-full">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <CardTitle className="text-lg">Summary</CardTitle>
        {summary && !isLoading && <ExportButton summary={summary} />}
      </CardHeader>
      <CardContent className="flex-1 min-h-0">
        <ScrollArea className="h-full max-h-[calc(100vh-280px)]">
          {!summary && !isLoading && (
            <div className="flex items-center justify-center h-[300px] text-muted-foreground">
              <p className="text-center">
                Paste a meeting transcript and click Summarize to get started.
              </p>
            </div>
          )}
          {isLoading && !summary && (
            <div className="flex items-center justify-center h-[300px]">
              <div className="flex items-center gap-2 text-muted-foreground">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <p>Analyzing transcript...</p>
              </div>
            </div>
          )}
          {summary && (
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {summary}
              </ReactMarkdown>
              {isLoading && (
                <span className="inline-block h-4 w-1 animate-pulse bg-primary ml-0.5" />
              )}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
