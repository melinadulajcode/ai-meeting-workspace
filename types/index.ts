export interface ActionItem {
  task: string;
  assignee: string;
  deadline: string;
}

export interface MeetingSummary {
  id: string;
  title: string;
  transcript_preview: string;
  summary_markdown: string;
  action_items: ActionItem[];
  created_at: string;
}

export interface StreamChunk {
  type: "chunk" | "done" | "error";
  content?: string;
  message?: string;
}
