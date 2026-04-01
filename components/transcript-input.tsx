"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SAMPLE_TRANSCRIPTS } from "@/lib/prompts";

interface TranscriptInputProps {
  transcript: string;
  setTranscript: (value: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
}

export default function TranscriptInput({
  transcript,
  setTranscript,
  onSubmit,
  isLoading,
}: TranscriptInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setTranscript(text);
    };
    reader.readAsText(file);

    // Reset input so same file can be uploaded again
    e.target.value = "";
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (transcript.trim() && !isLoading) onSubmit();
    }
  };

  return (
    <Card className="flex flex-col h-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">Meeting Transcript</CardTitle>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_TRANSCRIPTS.map((sample) => (
            <Badge
              key={sample.label}
              variant="secondary"
              className="cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
              onClick={() => setTranscript(sample.text)}
            >
              {sample.label}
            </Badge>
          ))}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col flex-1 gap-3">
        <Textarea
          placeholder="Paste your meeting transcript here..."
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          onKeyDown={handleKeyDown}
          className="flex-1 min-h-[300px] resize-none font-mono text-sm"
          disabled={isLoading}
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.text"
              onChange={handleFileUpload}
              className="hidden"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
            >
              Upload File
            </Button>
            {transcript && (
              <span className="text-xs text-muted-foreground">
                {transcript.length.toLocaleString()} chars
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {transcript && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTranscript("")}
                disabled={isLoading}
              >
                Clear
              </Button>
            )}
            <Button
              onClick={onSubmit}
              disabled={!transcript.trim() || isLoading}
              size="sm"
            >
              {isLoading ? "Summarizing..." : "Summarize"}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Ctrl+Enter to submit. Supports .txt and .md files.
        </p>
      </CardContent>
    </Card>
  );
}
