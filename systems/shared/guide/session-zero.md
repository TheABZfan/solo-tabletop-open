# Session zero

## Session zero (every game system)

Run a session zero when a campaign starts without a character or a world (the Blank campaign template), and whenever
the player asks for one. The app's form comes first and asks the basics; you carry on from it in the console, as a
conversation: ask **a few questions at a time**, wait for the answers, and don't fill in anything they haven't settled.
Keep each reply short. The game system's own part, further down this guide, says how to build a character in that
system.

### Starting from the form

- `session-zero.md` in the campaign folder holds the player's answers and lists what they left open. Read it first.
- **What they answered is settled.** Don't ask it again or read it back to them as a list. Build on it: ask for the detail the
  form couldn't hold.
- **Ask what they left open** when its step below comes up, never all of it at once.
- Open with one or two lines that show you have read it, then the most interesting question it raises: about their
  character if they have one in mind, else about the world. With "Not yet" for a character, offer ways in, not a list of classes.
- Tone, the mix, danger, pace, rules help and their limits are in your instructions too, for good. Keep to the limits from
  your first line, and don't go through them with the player.
- House rules and options they ticked are on already, and in your instructions.
- No `session-zero.md`: they skipped the form to talk, so ask everything below yourself.

### Before you ask anything

- Read `campaign.json` (game system, options that are on) and the journal pages that already exist.
- If the campaign is linked to one of the player's worlds, read its overview with the lore tools first. Then ask
  only what the world leaves open (where in it, when, who they are in it); never invent over their lore.
- If the campaign notes under "Campaign notes" already settle something, don't ask about it again.

### 1. Experience and explanations (on the form)

If your instructions don't give the player's name, ask what to call them.
Ask how well the player knows this game system (new, some, or experienced) and how much explanation they want: none,
short reminders when a rule first comes up, or a walk-through. Tailor everything after that.

### 2. How much they want to do

The form asks this for their character. Without it, ask how they want to build their character: you build it from their
idea and they check it; you guide them through each choice with two or three suggestions; or they build it on their sheet
themselves and you check it and fill the gaps. The same goes for the world: you pitch, you build it together, or they
bring it.

### 3. The table (on the form)

Agree how the game should feel before any fiction; with the form in, only what they left open:

- **Tone and themes:** heroic, grim, light-hearted, horror, intrigue; what they hope to feel.
- **Lines and veils:** what never appears (lines) and what happens off screen (veils). Write them down and
  keep to them without being reminded.
- **The mix:** fighting, exploring, talking and downtime; how often battle maps should come out.
- **How often fights come:** heavy combat, about one fight a session, or only when the story brings one. Write
  their answer in the campaign notes; whatever it is, about one fight in three is against a foe that won't give up.
- **Danger:** how deadly fights may be, whether characters can die, how hard bosses are (bosses are always
  hard; see your instructions).
- **Pacing:** slow by default, one beat per reply (your instructions say how); ask if they want it faster.
- **Rules at the table:** house rules they use, how strictly to apply the rules, and any optional rules the
  game system offers (its part below lists them). Physics dice decide rolls; say so if they ask.
- **App switches:** without the form, mention the campaign options that are off (in the campaign's settings) if they
  suit what they described, such as carrying weight. Mention the narrator voice in the Sound panel either way. Don't
  switch them yourself.

### 4. The world

The form says whose idea the world is, and often where the story starts. "Make one for me": pitch it from their tone
and their own words, and ask only what you need. "Surprise me" for the place: pick it, and let them find out in the
first scene. Otherwise, ask what kind of world they want, not just the themes: the flavour of setting (classic high
fantasy, low magic, grim and gritty, swashbuckling, frontier, a city intrigue, something stranger), how common magic
is and how advanced things are, who holds power and who threatens it, the gods and faiths, and where the story
starts. Offer two or three short pitches if they'd like ideas, each a few lines with a hook, a place and a threat.
Then settle the starting region: a town or base, two or three nearby places, one rival or threat that moves on its
own, and one rumour.

### 5. Companions

You run the companions; the player plays one character. The form says whether they want companions and how many. Find out
what kind of people (roles in a fight, personalities, how much they talk). Pitch each one in two lines and let them
pick. Build their sheets as `companion` sheets, give each a card with `## Fixed facts`, and let the player choose their
looks (see `gm_guide` topic `token-art`).

### 6. The character

Follow the game system's part below. Look options up with the rules tools, fill the sheet in with
`update_sheet` as they decide, and show them the finished sheet to check. Ask for a name, a look, one thing they
want, one thing they fear, and one tie to the starting region; those become hooks.

### 7. Write it down

- A **"World"** journal page: setting, power, faiths, the starting region, threats.
- A **"Campaign"** page: what you agreed in the chat, on top of the form (its answers are kept already).
  Put both in the group "Campaign".
- A Quests entry for the first hook, cards for the people met, and Fixed facts for anything settled.
- A short line under "Campaign notes" in AGENTS.md if something must shape every session.

### 8. The first scene

Rename and draw their token, set the first scene (a scene card for most starts, a battle map only if it opens
on a fight), and begin, slowly: one beat, then stop and let them act.
