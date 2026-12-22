# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner of this Windows laptop (works at Swell Fitness). A beginner programmer who wants a helper
that is always there on the desktop. Uses it during the workday: between tasks, during and after online meetings
(Zoom, Teams, Meet), and when they want to learn something.

## Product Purpose

A personal AI companion that lives on the user's PC. It:
- chats and answers questions so the user learns along the way;
- does tasks on request: drafts (emails, messages, documents), research, to-do lists;
- records online meetings in the background and turns them into summaries and action items;
- remembers facts about the user and past meetings, and uses them in later replies.

Success: the user reaches for it instead of a browser search or a blank email, and trusts what it remembers.

## Positioning

Runs fully on the user's own laptop with local models (Ollama): free to use, nothing sent to a cloud AI. It has a
character of its own, a happy wave that sits on the desktop, instead of being a chat tab.

## Operating Context

- Windows 11 laptop (Dell Pro 14, Core Ultra 5, 32 GB RAM, Intel iGPU). Often on battery.
- Local AI: Ollama at `127.0.0.1:11434`. `qwen3.5:4b` for chat (~12 tokens/s, 15-30 s per reply);
  `gpt-oss:20b` for meeting summaries (~8 tokens/s, runs in the background).
- Replies are slow by cloud standards: waiting is a normal state, not an error.
- Meetings happen online; the user records the call audio or uploads a recording.

## Capabilities and Constraints

- Memory: the assistant saves facts it learns and says so in the chat. A memory page lists everything it remembers;
  the user can edit or delete any item. All data stays on the PC.
- Recording meetings needs everyone's consent (Australian law): the app reminds the user at the start.
- No paid APIs. Speech-to-text will be local (Whisper), not Ollama.
- Research needs a web search source: undecided.
- Connecting to the user's apps (calendar, email): later, not in v1.
- Undecided: how the desktop character is delivered (always-on-top desktop window vs browser app window).

## Brand Commitments

- Character: a **happy wave**. The user supplies the base model; the interface colours and animates it. Do not
  replace it with a different mascot.
- Voice: **playful buddy**. Casual, a bit of humour, still helpful and clear for a beginner.
- Repository name: CatAssistant. Product name not decided yet.

## Evidence on Hand

- Wave character model: user's photo at `assets/wave-model-reference.png` (white 3D print).
- Sky-blue character drawn from it: `public/wave.svg` (idle bob, waving arm, blink; still when reduced motion
  is on). Preview: `assets/wave-preview.png`. Awaiting the user's approval.
- No other brand assets yet. Do not invent testimonials, usage numbers or features.

## Product Principles

1. Present, not pushy: always reachable on the desktop, never in the way.
2. Honest about memory: the user can always see what it knows and change it.
3. Private by default: everything runs and stays on this PC.
4. Teach while helping: explain in plain words when the user is learning.
5. Patient waiting: slow local replies always show that it is working.
