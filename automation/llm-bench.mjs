// Times local Ollama models on the assistant's 3 jobs. Prints speed; saves answers for a quality check.
// Run: node automation/llm-bench.mjs qwen3.5:4b qwen3.5:9b gpt-oss:20b   (env: OUT=file.md, OLLAMA=url)
import { writeFileSync } from 'node:fs';

const OLLAMA = process.env.OLLAMA || 'http://127.0.0.1:11434';
const OUT = process.env.OUT || 'automation/llm-bench-answers.md';
const models = process.argv.slice(2);
if (!models.length) { console.error('Give model names, e.g. qwen3.5:4b'); process.exit(1); }

// Fictional meeting, no real people.
const MEETING = `Sam: Okay, let's start. Three things today: the spring timetable, the new booking app, and the
end-of-year party. Priya, timetable first?
Priya: Yes. Morning classes are full most weeks, but the Thursday 7pm class averages four people. I'd move it
to Tuesday 6pm, which has a waitlist. I need a decision by Friday so I can tell members two weeks ahead.
Sam: Agreed, move it. Priya, you send the member email. Next, the booking app.
Leo: The trial ends on the 15th. Members like it, but it costs $180 a month and doesn't do waitlists. The other
option is $120 with waitlists, but setting it up takes about a week and we'd have to move all the memberships.
Sam: Waitlists matter. Leo, get a written quote from the cheaper one and check if they'll move our data for us.
Let's decide at next week's meeting.
Leo: Will do. I'll have the quote by Wednesday.
Priya: For the party, the cafe next door can do the 19th for up to 40 people, $25 a head.
Sam: Book it, but cap it at 30 for now. Priya, put a deposit down. I'll write the invite.
Leo: One more thing, the front door lock keeps sticking. Someone could get locked out.
Sam: Good catch. I'll call the locksmith today. Anything else? No? Thanks, everyone.`;

const TASKS = [
  { name: 'draft', ctx: 4096,
    prompt: 'Write a short, friendly email to a supplier asking to move our Thursday delivery to Friday morning this week. Under 120 words.' },
  { name: 'meeting', ctx: 8192,
    prompt: `Summarise this meeting in 3 bullet points, then list every action item as "- [ ] Owner: task (due date if said)".\n\n${MEETING}` },
  { name: 'question', ctx: 4096,
    prompt: 'Explain in simple words, for a beginner, what an API is and give one everyday example. Under 150 words.' },
];

// gpt-oss only accepts thinking levels; the others take true/false.
const think = m => m.startsWith('gpt-oss') ? 'low' : false;

const rows = [], answers = [];
for (const model of models) {
  for (const t of TASKS) {
    const r = await fetch(`${OLLAMA}/api/generate`, {
      method: 'POST',
      body: JSON.stringify({ model, prompt: t.prompt, stream: false, think: think(model), options: { num_ctx: t.ctx } }),
    });
    if (!r.ok) { console.error(`${model} ${t.name}: HTTP ${r.status} ${await r.text()}`); continue; }
    const j = await r.json();
    const s = ns => ns / 1e9;
    const row = {
      model, task: t.name,
      load_s: s(j.load_duration).toFixed(1),
      read_tok_s: (j.prompt_eval_count / s(j.prompt_eval_duration)).toFixed(1),
      write_tok_s: (j.eval_count / s(j.eval_duration)).toFixed(1),
      out_tokens: j.eval_count,
      total_s: s(j.total_duration).toFixed(1),
    };
    rows.push(row);
    console.log(Object.values(row).join('\t'));
    answers.push(`## ${model} / ${t.name}\n\n${j.response.trim()}\n`);
  }
}
console.table(rows);
writeFileSync(OUT, answers.join('\n'));
console.log(`Answers saved to ${OUT}`);
