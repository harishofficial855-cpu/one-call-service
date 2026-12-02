const MAX_GROUPS = 1000;

export const isLeadAiConfigured = () => Boolean(process.env.OPENAI_API_KEY?.trim());

export const generateLeadSummary = async (aggregates, eventCount) => {
  if (!isLeadAiConfigured()) {
    const error = new Error('AI lead summaries are not configured');
    error.statusCode = 503;
    throw error;
  }

  const data = aggregates.slice(0, MAX_GROUPS);
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content: 'Summarize only the supplied aggregate customer-interest metrics. Do not infer identity, demographics, intent beyond the recorded click, or facts not present. State that clicks do not prove a completed call or conversation. Return concise plain text.',
        },
        { role: 'user', content: JSON.stringify({ eventCount, groupedEvents: data }) },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const error = new Error(`AI provider returned HTTP ${response.status}`);
    error.statusCode = 502;
    error.code = 'LEAD_AI_REQUEST_FAILED';
    throw error;
  }
  const payload = await response.json();
  const summary = payload.choices?.[0]?.message?.content?.trim();
  if (!summary) {
    const error = new Error('AI provider returned an empty summary');
    error.statusCode = 502;
    error.code = 'LEAD_AI_EMPTY_RESPONSE';
    throw error;
  }
  return summary;
};
