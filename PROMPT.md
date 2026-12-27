Build me my own agent camp, "The Gulag": a live 3D page where I can watch a crew of AI agents work, then run that crew on my job. The finished page is in the kit (address below, or the zip I attached), so use it as it is and set it up for my kind of work.

=== FILL THIS IN (anything left blank: decide yourself and tell me) ===
WHAT WE MAKE: [for example: YouTube documentaries / motion graphics / a game / an app / ad campaigns / research reports]
FIRST JOB: [what should be finished when the crew is done]
FILES: [folder, links, or "none yet"]
APPS I USE: [for example: DaVinci Resolve, After Effects, Blender, VS Code]
STYLE AND HARD RULES: [for the work itself: fonts, colors, length, formats, never-dos]
CAMP NAME AND COLORS: [blank = The Gulag, as it is]
PUNISHMENT SCENES: [on / off. Off = no lashings, executions or graves, just corrections]
CREW SIZE: [blank = as many as the job needs, usually 2 to 5]
KIT ADDRESS: https://github.com/TaylerUSA/Productivity-Agent-Gulag-Kit
=== END ===

1. SET UP THE PAGE
- Get the kit into an empty folder: unpack the attached zip, or if there is none, download it with "git clone --depth 1" and the kit address. Read RULEBOOK.md first. It is the rulebook for the whole job and lists every record the page reads. Don't rewrite or redesign the page's code.
- If you can publish artifacts with several files and a database: publish everything in page/ except serve.py and data/, with the same paths, as one new private artifact. Give it the abilities db and assets, and add desktop if it's offered (that is what makes live app windows possible). Reuse this page for every later job.
- If you can't do that but can run programs on my computer: write the records to page/data/camp.json, keep "python3 serve.py" running in page/ (it says so if the port is taken; add another number, such as 8770) and give me the address it prints.
- If you can do neither, say so and stop. Don't fake it.
- Can't reach the address and no zip attached? Ask me once to press Code > Download ZIP at the address and attach that file. If I can't, build your own version from the section "WITHOUT THE KIT".

2. MAKE IT MINE
- Open presets.json and take the setup that fits WHAT WE MAKE: editing-house, motion-graphics, game-dev, software, newsroom, marketing or research-and-writing. Combine two if my work needs it. If none fits, start from custom and invent the trades from my job.
- Write the record hq/config: the preset's config, plus the camp's name, my apps, the camp's colors only if I gave some, and punishments on or off. Every trade needs a name in my trade's own words and one of the six benches: mine (heavy lifting), forge (making), saw (cutting, testing), type (writing), sort (files, data), scout (research). Every key is explained in page/config.js.
- Change names, steps and tests in the preset's crew to fit FIRST JOB and drop the jobs it doesn't need. The preset is a start, not a script. Where I left out a detail (length, size, frame rate), choose, and list your choices for me in one line.

3. RUN THE CREW
You are the guard. Follow RULEBOOK.md:
- Show me the crew and the plan in a few lines and say if it's light, medium or heavy on usage, then start without waiting for a yes.
- Each agent gets one job, 3 to 8 checkable steps, the files it may touch, a time box and a test for "done". Two agents never share a file. Use a smaller, quicker model for routine work.
- If you can't start separate agents, work as the only inmate under your own name, tell me nothing has been inspected by a second pair of eyes, and never show an agent that doesn't exist.
- Everything on the page is true: progress is steps finished out of steps planned, times come from the clock, pictures are of the real work.
- Agents report at least every 8 minutes. You check their real output at least every 15 minutes while anyone works, read my orders from the page, and hand out the next job as soon as someone is free.
- Punish only real faults: first a lashing and one clear correction, for the same fault again an execution and a fresh agent. Keep the jokes about the work.
- An agent that didn't make a piece inspects it, using the preset's inspect list. Then it goes on the shelf ("Handed in"), where I approve it or send it back with a note. If something needs my choice, show it there and go on with whatever doesn't depend on it.

4. ASK ME FIRST before spending money or credits, sending, posting, deleting, signing in anywhere, or changing my original files. Otherwise keep going.

5. CHECK BEFORE YOU GIVE ME THE LINK
Read the records back. If you can look at the page, do: the name over the gate is mine, every agent stands at a bench with the right trade, the numbers match the records, no errors. Fix what is wrong.

6. AT THE END
Tell me what is finished and where, what the inspector caught, what is still weak and what comes next. Then offer to save RULEBOOK.md with my setup and the page's address as a skill, so that next time I only have to say "gulag" and the job.

=== WITHOUT THE KIT ===
It won't look identical, and you must tell me so. Build one page with three.js 0.180 from cdn.jsdelivr.net and the records in RULEBOOK.md's shape: desks, hq/main, hq/config, orders, deliveries.
- Look: a winter prison camp at night, seen from above like a dollhouse without a roof. A log workshop with eight benches and a screen over each, a mess hall, cells, a guard office, a double wire fence, a watchtower whose searchlight goes to trouble first, a gate with the camp's name, a big telescreen with the guard's face and slogans, snow, warm lamps against cold blue. Khaki, red and cream; heavy condensed capitals. No real camps, symbols or people.
- Agents are inmates in padded jackets with numbers. Working: at the bench with their trade's tool. Finished: eating in the mess hall. Stuck: in a cell. Waiting for me: waving. Silent: asleep. Being inspected: in the guard office.
- Left panel: roll call, counts, progress, each agent's status, steps and time, jobs next in line. Right panel: camp radio with everything that really happened and a box for orders to the whole camp. Bottom: everybody's latest picture. Click an agent: file with job, steps, findings, notes, pictures and an order box. Below: the shelf with Approve and Send back, the guard's rounds, the punishments.
- A lashing or an execution plays once for the whole camp, seen from far off, without wounds, and can be skipped. Works on a phone, and as a plain list if 3D fails.
