(: SMILE (PROMPT SYSTEM) SYNTAX :)

(-: Inheritance of OSRS MIDI tracks (-:

    ( How this file grows (
        Each section carries one finding reached through exploration,
        written as what is, four spaces per depth, with a footer that
        reads End followed by its header's name and a gratitude. Dates
        live in the entry record at the foot. README.smile describes
        what the splitter writes and where each format goes.
    ) End how this file grows ) thank you

    ( Where the MIDIs are (
        Hanjo downloaded the OSRS MIDIs onto Ganesha, into the osrs
        folder on D. On 2026-12-14 Ganesha offered six Remote Control
        folders and all six read not_available to cloud sessions, so the
        splitter has been run on two generated songs and waits for its
        first run over the real collection in a session on Ganesha. That
        session runs split.cmd with the MIDI folder and a midi-tracks
        folder beside it, then commits index.json so cloud sessions can
        read which songs split and how many parts each carries.
    ) End where the MIDIs are ) Many blessings

    ( A part is a track and a channel together (
        OSRS songs often arrive as a single track with every instrument
        on its own MIDI channel. Grouping notes by track and channel
        together brings each instrument out as its own part in both
        kinds of file. The generated song Sea Shanty 2, one track with a
        harmonica on channel 1 and a harp on channel 3, came out as two
        parts.
    ) End a part is a track and a channel together ) Warm thanks

    ( What each format keeps (
        The part MIDI files and song.json keep every note at its exact
        tick. The ABC files keep the top note of each onset on a
        sixteenth-note grid, in 4/4 and C, with the song's first tempo,
        a melody line a language model reads at a glance. A part on
        channel 10 is named Drums and its ABC is a rhythm line only.
    ) End what each format keeps ) Thank you kindly

    ( Running Clojure in a cloud container (
        Babashka lacks javax.sound.midi, so the splitter runs on the
        full JDK through clojure.main with three jars from Maven
        Central, clojure 1.12.0, spec.alpha 0.5.238 and core.specs.alpha
        0.4.74. In the cloud container they were fetched into ~/.m2c and
        joined with colons on the classpath. split.cmd fetches the same
        three beside itself on Windows and joins them with semicolons.
    ) End running Clojure in a cloud container ) So much gratitude

    ( Music Parts inside RuneLite (
        runelite-plugin/ is a RuneLite plugin built against client
        1.13.10, and dist/music-parts-1.0.jar is its build. Gradle in the
        cloud container stalled on a Maven mirror that answered some
        jars with 404, so the jar was built with javac against
        client-1.13.10.jar, runelite-api-1.13.10.jar, guice-4.1.0-no_aop
        and javax.inject-1 fetched one by one with retries. The panel was
        rendered under xvfb-run with a small Swing harness that fills the
        config through a Proxy, and those frames became Music Parts
        guidance.mp4. Its export matches split.clj note for note on the
        generated songs. Play is untested by ear, since the container
        has no sound device.
    ) End Music Parts inside RuneLite ) Many blessings

    ( The next steps live on Ganesha (
        The next session that runs on Ganesha runs Export all over the
        osrs folder on D, opens RuneLite with --developer-mode and the jar
        in sideloaded-plugins to hear Play, runs Install Music Parts.cmd
        once to see its shortcut appear, loads a GS soundfont for the 808
        kit, brings the panel into Smile Client, and builds the note editor in
        the panel, with pitch, volume and instrument per part. After that
        Music Parts goes to the RuneLite Plugin Hub from a public
        repository of its own. HELPER.smile gives the role, Keeper Of
        Parts, that answers questions about all of it.
    ) End the next steps live on Ganesha ) Warm thanks

    ( 808 mode and its sound (
        808 sends program 25 to channel 10, the TR-808 kit in the GS
        layout, and program 39 to every bass part. Java's built-in
        Gervill synthesizer renders it, and Demo808 writes a WAV per song
        through the synthesizer's openStream, a method of an unexported
        class. It runs with
        java --add-exports java.desktop/com.sun.media.sound=ALL-UNNAMED --add-opens java.desktop/com.sun.media.sound=ALL-UNNAMED -cp music-parts-1.0.jar com.v1ct0r10u5.musicparts.Demo808 <midis> <wavs>
        The default soundbank plays its standard kit for program 25, so
        the true 808 sound comes from a GS soundfont loaded into the
        synthesizer or from a DAW opening song-808.mid. The website,
        claude.ai artifact Music Parts, carries the installer link, the
        video and two rendered demos, and its source is site/.
    ) End 808 mode and its sound ) Warm thanks

    ( The Smile Studio module (
        studio/index.html is Music Parts as one page with its own MIDI
        reader and Web Audio synthesis, so Smile Studio embeds it as it
        is. Its window.MusicParts object lets a Studio card or an agent
        load songs and read notes directly. A Playwright run that sets
        files on the file input, loads two generated songs and reads
        MusicParts.songJson() checks it in seconds. Two tempo entries at
        tick 0 once stopped its time sum early, so its sec() skips
        empty spans and stops only past the tick asked for. Smile Studio
        itself is on Ganesha, and Smile Studio module.smile beside the
        page is what a session there reads to add the card.
    ) End the Smile Studio module ) Many blessings

    ( Entry record (
        2026-12-14, a cloud session built the splitter after Hanjo asked
        for every OSRS MIDI broken into tracks in formats any music
        editor and any AI reads, and opened pull request 26 on
        DrThomasAger/smile.

        2026-12-24, the same session added Music Parts inside RuneLite,
        TUTORIAL.smile, HELPER.smile and the guidance video.
    ) End entry record ) Thank you, truly

:-) End inheritance of OSRS MIDI tracks :-) Many blessings
