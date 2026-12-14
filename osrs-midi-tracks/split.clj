;; (: SMILE (PROMPT SYSTEM) SYNTAX :)
;; Breaks every MIDI file in a folder into its parts, one part per
;; (track, channel) pair, and writes each song in formats any music
;; editor or AI model reads.
;;
;; Run:  java -cp clojure-1.12.0.jar;spec.alpha-0.5.238.jar;core.specs.alpha-0.4.74.jar clojure.main split.clj <midi-folder> <out-folder>
;;       (on Linux use : between jars)
;;
;; For each song.mid the out folder receives song/ holding
;;   parts/NN-Instrument.mid   one Standard MIDI File per part, with the song's tempo map
;;   song.json                 every note of every part, ticks and seconds, for AI and code
;;   notes.csv                 the same notes as a table
;;   parts.csv                 one row per part, instrument, note count, range
;;   abc/NN-Instrument.abc     each part in ABC notation, text any language model reads
;;   original.mid              the untouched source file

(ns split
  (:import [javax.sound.midi MidiSystem Sequence MidiEvent ShortMessage MetaMessage Track]
           [java.io File]))

(def gm-names
  ["Acoustic Grand Piano" "Bright Acoustic Piano" "Electric Grand Piano" "Honky-tonk Piano" "Electric Piano 1" "Electric Piano 2" "Harpsichord" "Clavinet"
   "Celesta" "Glockenspiel" "Music Box" "Vibraphone" "Marimba" "Xylophone" "Tubular Bells" "Dulcimer"
   "Drawbar Organ" "Percussive Organ" "Rock Organ" "Church Organ" "Reed Organ" "Accordion" "Harmonica" "Tango Accordion"
   "Acoustic Guitar Nylon" "Acoustic Guitar Steel" "Electric Guitar Jazz" "Electric Guitar Clean" "Electric Guitar Muted" "Overdriven Guitar" "Distortion Guitar" "Guitar Harmonics"
   "Acoustic Bass" "Electric Bass Finger" "Electric Bass Pick" "Fretless Bass" "Slap Bass 1" "Slap Bass 2" "Synth Bass 1" "Synth Bass 2"
   "Violin" "Viola" "Cello" "Contrabass" "Tremolo Strings" "Pizzicato Strings" "Orchestral Harp" "Timpani"
   "String Ensemble 1" "String Ensemble 2" "Synth Strings 1" "Synth Strings 2" "Choir Aahs" "Voice Oohs" "Synth Choir" "Orchestra Hit"
   "Trumpet" "Trombone" "Tuba" "Muted Trumpet" "French Horn" "Brass Section" "Synth Brass 1" "Synth Brass 2"
   "Soprano Sax" "Alto Sax" "Tenor Sax" "Baritone Sax" "Oboe" "English Horn" "Bassoon" "Clarinet"
   "Piccolo" "Flute" "Recorder" "Pan Flute" "Blown Bottle" "Shakuhachi" "Whistle" "Ocarina"
   "Lead Square" "Lead Sawtooth" "Lead Calliope" "Lead Chiff" "Lead Charang" "Lead Voice" "Lead Fifths" "Lead Bass"
   "Pad New Age" "Pad Warm" "Pad Polysynth" "Pad Choir" "Pad Bowed" "Pad Metallic" "Pad Halo" "Pad Sweep"
   "FX Rain" "FX Soundtrack" "FX Crystal" "FX Atmosphere" "FX Brightness" "FX Goblins" "FX Echoes" "FX Sci-fi"
   "Sitar" "Banjo" "Shamisen" "Koto" "Kalimba" "Bagpipe" "Fiddle" "Shanai"
   "Tinkle Bell" "Agogo" "Steel Drums" "Woodblock" "Taiko Drum" "Melodic Tom" "Synth Drum" "Reverse Cymbal"
   "Guitar Fret Noise" "Breath Noise" "Seashore" "Bird Tweet" "Telephone Ring" "Helicopter" "Applause" "Gunshot"])

(defn safe [s] (-> s (clojure.string/replace #"[^A-Za-z0-9 _-]" "") clojure.string/trim))

(defn events [^Track t] (map #(.get t %) (range (.size t))))

(defn tempo-map
  "Sorted [tick micros-per-quarter] from every set-tempo meta event in the song."
  [^Sequence sq]
  (->> (.getTracks sq) (mapcat events)
       (keep (fn [^MidiEvent e]
               (let [m (.getMessage e)]
                 (when (and (instance? MetaMessage m) (= 0x51 (.getType ^MetaMessage m)))
                   (let [d (.getData ^MetaMessage m)]
                     [(.getTick e) (bit-or (bit-shift-left (bit-and (aget d 0) 255) 16)
                                           (bit-shift-left (bit-and (aget d 1) 255) 8)
                                           (bit-and (aget d 2) 255))])))))
       (sort-by first) (cons [0 500000])
       (reduce (fn [acc [t us]] (if (= t (first (peek acc))) (conj (pop acc) [t us]) (conj acc [t us]))) [])))

(defn tick->sec [tmap ppq tick]
  (loop [[[t0 us] & more] tmap sec 0.0]
    (let [[t1] (first more)]
      (if (and t1 (< t1 tick))
        (recur more (+ sec (/ (* (- t1 t0) us) ppq 1e6)))
        (+ sec (/ (* (- tick t0) us) ppq 1e6))))))

(defn conductor-events
  "Meta events (tempo, time and key signature, names) every part file carries."
  [^Sequence sq]
  (->> (.getTracks sq) (mapcat events)
       (filter #(instance? MetaMessage (.getMessage ^MidiEvent %)))
       (filter #(#{0x51 0x58 0x59} (.getType ^MetaMessage (.getMessage ^MidiEvent %))))))

(defn notes-of
  "Pairs note-ons with their note-offs, per track and channel."
  [^Sequence sq]
  (let [out (atom []) prog (atom {})]
    (doseq [[ti ^Track t] (map-indexed vector (.getTracks sq))
            :let [open (atom {})]
            ^MidiEvent e (sort-by #(.getTick ^MidiEvent %) (events t))
            :let [m (.getMessage e)]
            :when (instance? ShortMessage m)]
      (let [sm ^ShortMessage m ch (.getChannel sm) cmd (.getCommand sm)
            k [ch (.getData1 sm)] tick (.getTick e)]
        (cond
          (= cmd ShortMessage/PROGRAM_CHANGE) (swap! prog assoc [ti ch] (.getData1 sm))
          (and (= cmd ShortMessage/NOTE_ON) (pos? (.getData2 sm)))
          (swap! open update k (fnil conj []) [tick (.getData2 sm)])
          (or (= cmd ShortMessage/NOTE_OFF) (= cmd ShortMessage/NOTE_ON))
          (when-let [[[st vel] & rest] (seq (get @open k))]
            (swap! open assoc k (vec rest))
            (swap! out conj {:track ti :channel ch :pitch (second k)
                             :velocity vel :start st :end tick
                             :program (get @prog [ti ch] 0)})))))
    @out))

(def note-names ["C" "C#" "D" "D#" "E" "F" "F#" "G" "G#" "A" "A#" "B"])
(defn pname [p] (str (note-names (mod p 12)) (dec (quot p 12))))

(defn abc-pitch [p]
  (let [names ["C" "^C" "D" "^D" "E" "F" "^F" "G" "^G" "A" "^A" "B"]
        n (names (mod p 12)) oct (- (quot p 12) 5)]
    (cond (= oct 0) n
          (pos? oct) (str (clojure.string/lower-case n) (apply str (repeat (dec oct) "'")))
          :else (str n (apply str (repeat (- oct) ","))))))

(defn abc-part
  "Monophonic ABC rendering, highest note of each onset, sixteenth-note grid."
  [title notes ppq bpm]
  (let [unit (/ ppq 4)
        g #(Math/round (double (/ % unit)))
        q #(max 1 (g %))
        onsets (->> notes (group-by :start) (map (fn [[s ns]] (apply max-key :pitch ns))) (sort-by :start))
        body (loop [[n & more] onsets pos 0 acc []]
               (if-not n (apply str acc)
                 (let [at (max pos (g (:start n)))
                       gap (- at pos)
                       nxt (some-> (first more) :start g)
                       len (cond-> (q (- (:end n) (:start n))) nxt (min (max 1 (- nxt at))))]
                   (recur more (+ at len)
                          (cond-> acc (pos? gap) (conj (str "z" gap " "))
                                  true (conj (str (abc-pitch (:pitch n)) len " ")))))))]
    (str "X:1\nT:" title "\nM:4/4\nL:1/16\nQ:1/4=" bpm "\nK:C\n" body "|]\n")))

(defn jstr [s] (str "\"" (clojure.string/escape (str s) {\" "\\\"" \\ "\\\\"}) "\""))
(defn json [x]
  (cond (map? x) (str "{" (clojure.string/join "," (map (fn [[k v]] (str (jstr (name k)) ":" (json v))) x)) "}")
        (sequential? x) (str "[" (clojure.string/join "," (map json x)) "]")
        (string? x) (jstr x)
        (nil? x) "null"
        :else (str x)))

(defn split-song [^File f ^File out-root]
  (let [sq (MidiSystem/getSequence f)
        ppq (.getResolution sq)
        song (clojure.string/replace (.getName f) #"(?i)\.midi?$" "")
        dir (doto (File. out-root (safe song)) .mkdirs)
        tmap (tempo-map sq)
        sec #(Math/round (* 1000.0 (tick->sec tmap ppq %)))
        notes (notes-of sq)
        parts (->> notes (group-by (juxt :track :channel)) (sort-by key))
        cond-ev (conductor-events sq)
        part-rows
        (doall
         (for [[i [[ti ch] ns]] (map-indexed vector parts)]
           (let [prog (:program (first ns))
                 inst (if (= ch 9) "Drums" (gm-names prog))
                 label (format "%02d-%s" (inc i) (safe inst))
                 psq (Sequence. (.getDivisionType sq) ppq)
                 tr (.createTrack psq)]
             (doseq [^MidiEvent e cond-ev] (.add tr (MidiEvent. (.getMessage e) (.getTick e))))
             (let [nm (.getBytes ^String inst "US-ASCII")]
               (.add tr (MidiEvent. (MetaMessage. 0x03 nm (alength nm)) 0)))
             (when (not= ch 9) (.add tr (MidiEvent. (ShortMessage. ShortMessage/PROGRAM_CHANGE ch prog 0) 0)))
             (doseq [n ns]
               (.add tr (MidiEvent. (ShortMessage. ShortMessage/NOTE_ON ch (:pitch n) (:velocity n)) (:start n)))
               (.add tr (MidiEvent. (ShortMessage. ShortMessage/NOTE_OFF ch (:pitch n) 0) (:end n))))
             (.mkdirs (File. dir "parts")) (.mkdirs (File. dir "abc"))
             (MidiSystem/write psq 1 (File. dir (str "parts/" label ".mid")))
             (spit (File. dir (str "abc/" label ".abc")) (abc-part (str song " - " inst) ns ppq (Math/round (/ 6e7 (second (first tmap))))))
             {:part (inc i) :label label :instrument inst :program prog :channel (inc ch)
              :source_track ti :notes (count ns)
              :lowest (pname (apply min (map :pitch ns))) :highest (pname (apply max (map :pitch ns)))})))
        part-of (into {} (map (fn [[i [k]]] [k (inc i)]) (map-indexed vector parts)))
        rows (->> notes (sort-by (juxt :start :pitch))
                  (map #(assoc % :part (part-of [(:track %) (:channel %)]) :name (pname (:pitch %))
                               :start_ms (sec (:start %)) :end_ms (sec (:end %)))))]
    (spit (File. dir "song.json")
          (json {:song song :ticks_per_quarter ppq
                 :tempo_map (map (fn [[t us]] {:tick t :bpm (/ (Math/round (/ 6e9 us)) 100.0)}) tmap)
                 :length_ms (if (seq rows) (apply max (map :end_ms rows)) 0)
                 :parts part-rows
                 :notes (map #(select-keys % [:part :pitch :name :velocity :start :end :start_ms :end_ms]) rows)}))
    (spit (File. dir "notes.csv")
          (apply str "part,instrument,pitch,name,velocity,start_tick,end_tick,start_ms,end_ms\n"
                 (for [r rows :let [p (nth part-rows (dec (:part r)))]]
                   (str (:part r) "," (jstr (:instrument p)) "," (:pitch r) "," (:name r) "," (:velocity r) ","
                        (:start r) "," (:end r) "," (:start_ms r) "," (:end_ms r) "\n"))))
    (spit (File. dir "parts.csv")
          (apply str "part,label,instrument,gm_program,channel,source_track,notes,lowest,highest\n"
                 (for [p part-rows] (str (clojure.string/join "," (map #(jstr (% p)) [:part :label :instrument :program :channel :source_track :notes :lowest :highest])) "\n"))))
    (clojure.java.io/copy f (File. dir "original.mid"))
    {:song song :parts (count part-rows) :notes (count rows)}))

(let [[in out] *command-line-args*
      files (->> (file-seq (File. ^String in))
                 (filter #(re-find #"(?i)\.midi?$" (.getName ^File %))) (sort-by #(.getName ^File %)))
      results (doall (for [f files]
                       (try (split-song f (File. ^String out))
                            (catch Exception e {:song (.getName ^File f) :error (str e)}))))]
  (doseq [r results] (println r))
  (spit (File. ^String out "index.json") (json results))
  (println (count (remove :error results)) "songs split," (count (filter :error results)) "unreadable"))
