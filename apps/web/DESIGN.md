# PickFlix — The Screening Room

The approved direction is version 01: a vintage cinema marquee at the entrance, a quiet room for picking and voting, and a film-led winner reveal. Keep it a website first, with desktop and phone layouts treated equally. Use “movie session,” not time-of-day language.

## Color and type

- `--ink` `#19171B`: charcoal main background. `--ink-2` `#231D23` and `--ink-3` `#302630`: content panels and raised controls.
- `--velvet` `#36232A`: burgundy for the home entry panel, theatrical surfaces and restrained callouts.
- `--cream` `#F5E9D3`: primary text. `--muted` `#D8C8C0` and `--faint` `#BCAAA8`: secondary labels and placeholder text.
- `--brass` `#D8AC69`: filled primary actions, rank markers, active cues and links. Pair solid brass controls with charcoal text. `--brass-hover` `#EDC588`: hover fill and visible keyboard focus.
- `--success` `#B7CBA7` and `--error` `#FFB8AD`: state colors. Pair them with text, icons or both. Stable rose, paper, plum and brass tints on avatars and missing posters are decorative, not status indicators.
- `--display`: self-hosted **Roboto Condensed Variable** for the marquee, winner title and headings. `--ui`: self-hosted **Roboto Variable** with an Arial fallback for subtitle-like clarity in movie metadata, actions, forms and reading text. Code and timer numerals stay tabular. Neither face is a requirement for unsupported scripts; use readable system fallbacks.

## Screens

- **Home:** the warm bulb frame and ruled ivory letterboard are the visual anchor; the heading is real text. Place the name, **Start a room**, and **Join room** together beside it from 760px and below it on smaller screens. The four-step guide explains the flow without gating access.
- **Join and room:** use small, unlit ticket-like code panels. Keep the lobby poster grid and side rail on desktop and the existing Pool / Add / Settings split on smaller screens. Put “Your pick” and “Added by …” below movie art, not over it.
- **Swipe and vote:** keep direct labels, drag/key/tap options as available, visible ordinal numbers, and a single main action. No candy-color ranking system.
- **Reveal:** let the winner’s backdrop and title carry the theatrical moment. Show provider information and **Where to watch & trailer** beside the title, then counts and rematch below. Preserve legible text and the normal actions when art is absent.
- **Profile and history:** use the same compact typography, thin rules, and neutral panels. Posters are the color in content-heavy views.

## Motion and source

On Home, a warm highlight steps along the top and bottom bulbs in opposite directions, over a row of always-lit lamps. The caption has a Pause lights control, and the chase stops when the sign is offscreen or the tab is hidden. The winner backdrop gets a one-shot projector fade; the title and controls never wait for it. With reduced motion, the bulbs stay steady, the backdrop is static, and swipe dragging is disabled while buttons and keyboard input remain available.

`src/styles/base.css` owns theme tokens, `components.css` owns shared controls and the letterboard, and `layout.css` owns route composition. The current SVG film-strip mark is a placeholder, not a finalized part of the visual system. Movie art and provider logos come from the existing TMDB integration; the inspiration photos are not bundled.
