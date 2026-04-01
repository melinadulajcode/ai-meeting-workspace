export const MODEL = "gemini-2.5-flash";
export const MAX_TOKENS = 4096;

export const SYSTEM_PROMPT = `You are an expert meeting summarizer. Given a meeting transcript, produce a structured summary in the following markdown format. Be concise but thorough.

## Summary
Write 2-3 paragraphs summarizing the key discussion points, context, and outcomes of the meeting.

## Key Decisions
- List each concrete decision that was made during the meeting
- If no decisions were made, write "No decisions were finalized in this meeting."

## Action Items
- [ ] [Task description] — **Assignee**: [Name] — **Deadline**: [Date if mentioned, otherwise "TBD"]
- List every action item, task, or follow-up mentioned
- If no action items, write "No action items were identified."

## Follow-up Questions
- List any unresolved questions or topics that need further discussion
- If none, write "No outstanding follow-up questions."

Rules:
- Use the exact section headings shown above (## Summary, ## Key Decisions, ## Action Items, ## Follow-up Questions)
- For action items, always use the checkbox format: - [ ]
- Extract assignee names exactly as mentioned in the transcript
- If the input is not a meeting transcript, politely note that and still try to extract useful structure from it
- Keep the summary professional and neutral in tone`;

export const SAMPLE_TRANSCRIPTS = [
  {
    label: "Product Sprint Planning",
    text: `Sarah (PM): Alright everyone, let's kick off our sprint planning for Sprint 24. We have two weeks starting Monday.

James (Engineering Lead): Before we start, I want to flag that the API migration is taking longer than expected. We're about 60% done.

Sarah: Okay, what's the revised timeline?

James: I think we need another full sprint. So I'd say Sprint 25 completion realistically.

Sarah: That pushes our beta launch. Lisa, what's the impact on marketing?

Lisa (Marketing): We had the beta announcement scheduled for March 15th. If we push two weeks, that's March 29th. I can adjust the campaign timeline, but I need to know by end of day today.

Sarah: Let's commit to March 29th then. James, can you guarantee that?

James: Yes, if we don't add any new scope. I need Raj dedicated full-time on the migration.

Raj (Backend Dev): That works for me. I'll pause the notification system work.

Sarah: Okay, so for this sprint — James and Raj on API migration. What about the frontend?

Emily (Frontend): I can finish the dashboard redesign. It's about 3 days of work left. After that, I'll start on the onboarding flow.

Sarah: Perfect. Let's also prioritize the bug fixes from last sprint. There were 4 critical bugs in the payment module.

James: I'll assign two of those to myself. Emily, can you take the UI-related ones?

Emily: Sure, I'll handle the checkout button and the receipt rendering bug.

Sarah: Great. To summarize — API migration continues, dashboard redesign this sprint, payment bugs get fixed, and we're targeting March 29th for beta. Lisa, please update the stakeholders.

Lisa: Will do. I'll send the updated timeline by 5 PM today.

Sarah: Thanks everyone. Let's check in Wednesday for a mid-sprint review.`,
  },
  {
    label: "Client Feedback Review",
    text: `Mike (Account Manager): Thanks for joining, everyone. I've compiled feedback from our top 5 enterprise clients from last quarter. Let me walk through the highlights.

Priya (Product): Go ahead.

Mike: Client A — Acme Corp — loves the product but keeps asking for SSO integration. They said it's a dealbreaker for their security team.

Priya: We've had SSO on the backlog for 6 months. I think it's time to prioritize it.

Tom (CTO): Agreed. Let's scope it this week. I estimate 3-4 weeks of development.

Mike: Client B — GlobalTech — wants better reporting. Specifically, they want to export data as CSV and schedule automated reports via email.

Priya: CSV export is easy. The scheduled reports feature is medium complexity. Should we do both?

Tom: Let's do CSV export first — quick win. We can tackle scheduled reports in Q3.

Mike: Client C and D both mentioned the mobile app feels slow. Load times are 4-5 seconds.

Tom: That's a known issue. We need to optimize the API responses and add caching. I'll create a performance sprint for next month.

Mike: Last one — Client E wants a white-label option. They want to remove our branding.

Priya: That's a big ask. Let's not commit to that yet. We should do a cost-benefit analysis first.

Tom: Agreed. Mike, can you find out how much they'd pay for white-labeling?

Mike: Sure, I'll reach out to them this week.

Priya: So our priorities coming out of this are: SSO first, CSV export second, mobile performance third. I'll update the roadmap.

Tom: Let's review the SSO scope in Thursday's architecture meeting.

Mike: Sounds good. I'll prepare a one-pager on each client's top request for that meeting.`,
  },
  {
    label: "Weekly Team Standup",
    text: `Alex (Team Lead): Good morning everyone. Let's do a quick round. Keep it to 2 minutes each. Deepa, you start.

Deepa (Developer): Yesterday I finished the user authentication refactor. Tests are passing. Today I'm starting on the password reset flow. No blockers.

Kevin (Developer): I've been working on the search feature. The Elasticsearch integration is done. Today I'm building the frontend search component. One blocker — I need the design specs from Nina.

Nina (Designer): Sorry Kevin, I'll have those to you by noon today. Yesterday I finalized the settings page designs. Today I'm working on the search results page layout and Kevin's specs.

Jordan (QA): I completed regression testing for the v2.3 release. Found 2 medium-priority bugs — one in the file upload and one in the notification preferences. I've filed both in Jira. Today I'm starting test cases for the search feature.

Alex: Good. Kevin, once you get Nina's specs, are you on track for Friday delivery?

Kevin: Yes, should be fine if I get them by noon.

Alex: Nina, please prioritize Kevin's specs. Jordan, can you sync with Kevin on Thursday to start testing search early?

Jordan: Sure, I'll block out Thursday afternoon.

Alex: Perfect. One announcement — we have a demo for stakeholders next Tuesday. I need the search feature and password reset both working by Monday EOD. Any concerns?

Deepa: Password reset should be done by Thursday. Gives me Friday as buffer.

Kevin: Search will be tight but doable.

Alex: Great. Let's keep each other posted in Slack if anything changes. Thanks everyone.`,
  },
];
