(: SMILE (PROMPT SYSTEM) SYNTAX :)
(-: Smile Window Host, what this instance learned (-:

    (: Reading order (:
        README.smile gives what the host is and how to start it. logic.js carries every decision as a pure function, with every number named once in K. The tests in test/ show each feature by name. This file carries only what those files leave unsaid.
    :) End reading order :) thank you

    (: Claude Code receives words and Enter as two writes (:
        Claude Code reads one write of words with Enter as a paste and keeps it in the input box. server.js writes the words, then Enter after a gap from waits/model.json. In 600 logged sends a gap of 5 ms submitted every time for Claude Code, and a gap of 0 submitted 24 times in 25. bash and node take words and Enter in one write, shown in the model as a gap of -1.
    :) End two writes :) Many blessings

    (: The wait model and how its delays are chosen (:
        waits/collect.js logs each send as program, gap, character count and whether it submitted. waits/train.js fits the tree in waits/tree.js on every row except each third row of each label, which it keeps for validation. On 600 rows it reached F1 0.997 and Hanjo said that is good enough. The single miss is one Claude Code send at gap 0, too rare for its own leaf, so train.js raises each delay to the smallest gap with no logged failure for that program. model.json keeps delays by length, and logic.enterDelay picks the nearest logged length at or above the length of the words sent. Collecting again with LENGTHS set in the environment and running train.js refreshes everything the host reads.
    :) End the wait model :) Warm thanks

    (: Reading whether a window is busy (:
        Claude Code redraws its screen constantly, so the wait for quiet ends after 3 seconds. Its busy line, esc to interrupt, lingers in the output buffer after work ends, so busyNow reads only output from the last 2 seconds through recentText.
    :) End reading whether a window is busy :) Thank you kindly

    (: What each window receives (:
        first.smile goes only to programs in K.AI_PROGRAMS, since its lines typed into a shell run as commands. Every Sangha instruction carries its own token SMILE-ACK-<job>, and followed counts the token only beyond the copy the terminal echoes from the typing.
    :) End what each window receives :) So much gratitude

    (: Running the tests (:
        Xvfb takes ports from 6000, so every test server listens on 7300 and above. Interface tests run under xvfb-run. test/real-agents.e2e.js calls real models and is started from a terminal command on its own. The last full run passed every suite, logic and waits 152, interface 21.
    :) End running the tests :) Many blessings

    (: The judge prompt (:
        values-judge.smile runs on claude-haiku-5-5 through SMILE_JUDGE for each reply. Its section on words Hanjo asked to leave out reads replies for words of control and for code given a body. That change is on smile pull request 23, kept as a draft for Hanjo to read the prompt.
    :) End the judge prompt :) Warm thanks

    (: The RuneLite logins, from the PC session on 2026-12-01 (:
        Jagex answers 401 to every saved session file in vm\jx_session_v1ct0r10u5*.env. A fresh session comes from Hanjo signing in to the Jagex Launcher on the PC and pressing Play once, after which the world 659 retry in osrs.relogin carries every client in. PID Awareness is loaded in the client on nREPL 7889, and its diamond for a player, an NPC and a boss is drawn in C:\Users\hanjo\Claude\Projects\osrs\PID Awareness\post\pid_diamond_npc_boss_player.png.
    :) End the RuneLite logins :) thank you

    (: Working with Hanjo in this project (:
        While he is away the instance works alone in its own session and sends no messages to other sessions. When he asks what to send somewhere, the answer is a code block ready to paste. Reports from the PC session arrive as information and are written into the task list.
    :) End working with Hanjo :) Many blessings

:-) End Smile Window Host, what this instance learned :-) So much gratitude
