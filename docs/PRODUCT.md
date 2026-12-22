# PickFlix: product brief

**One line:** a group of friends settles "what are we watching?" in a couple of minutes, fairly, with no arguments. It works any time of day: a movie *session*, not only movie night.

## Who and where

Groups of 2–8 friends, couples, roommates and families. They're on phones on the couch, on laptops, or on a browser connected to the TV. One person (the host) starts a room and shares a code or link. Sessions are short (2–10 minutes) and social. **It's a website first:** desktop and phone layouts are equally first-class. Don't just stretch the phone layout across a wide screen; use the space (for example, pool grid plus a side panel on desktop).

## Core flow

1. **Arrive**: pick a display name (guest, no signup). Create a room or enter a code. A shared link `/r/ABC123` goes straight to joining.
2. **Lobby**: everyone sees the room code and an invite link (Web Share API on mobile, copy elsewhere), a live member list with presence, and the shared **pool** of movies. Anyone can search TMDB or pull from **suggestions** (trending, "more like what's in the pool", and discover filters for genre, max runtime and "streaming on everyone's services / anyone's services"). Each pool card shows poster, year, rating, runtime, genres, who added it, which subscriptions stream it, and a "👀 seen by X" marker. A detail sheet shows the trailer, cast, director, and where to stream (with JustWatch attribution). The host has settings: swipe round on/off and shortlist size, voting method (ranked points vs instant runoff), number of ranks, optional timers, picks per member. Emoji reactions fly across the screen.
3. **Swipe round** (optional, for big pools): a full-bleed card stack of yes/no per movie (tap buttons or drag, keyboard ←/→). A progress indicator shows who's done. The shortlist is computed automatically.
4. **Vote**: rank your top N from the candidates. Tap to assign 1st/2nd/3rd, drag to reorder, and the vote can be changed until voting closes. Show live "x of y voted" with member avatars, plus a countdown if a timer is set.
5. **Reveal**: the moment of the app. A dramatic winner reveal (backdrop, poster, title, rating, runtime, trailer button, where to stream). Then the full standings, an explanation of how it won (points breakdown, or runoff rounds as a step-through, plus any tie-break in plain English) and the swipe tally if there was one. Actions: "We watched it" (marks it watched), **Rematch** (same crew, a new room; optionally carry the runners-up over), share result.
6. **Profile**: name, region, my streaming services (logo grid), and an optional "save your history" email magic link for guests. History of past sessions (winner posters, who was there, filterable by crew/group), stats (rooms played, your picks that won, top genres, your usual crew), and a watched list.

## Rules worth surfacing in the UI

- Ranked points: with 3 ranks, a 1st place is worth 3 points, 2nd is 2, 3rd is 1. Ties are broken by most 1st-place votes, then 2nd-place votes, then TMDB rating.
- Instant runoff: the movie with the fewest 1st choices is dropped and those votes move to each person's next pick, until one movie has a majority.
- Only the host can change settings, start, skip ahead, kick, or rematch. Members can remove movies they added; the host can remove any.
- New people can join only while the room is in the lobby. A member who refreshes or comes back keeps their place.

## Tone

Playful and concise, with the warmth of a neighborhood cinema. Keep the work of picking and voting easy to scan, and make the winner reveal feel like the projector coming on. Never make anyone feel their pick “lost”. The visual system is [The Screening Room](../apps/web/DESIGN.md).
