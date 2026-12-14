;; Builds module/ and composition/ of the Gemini web chat lens from tools/source.tsv.
;; bb tools/gen.clj tools/source.tsv .
(require '[babashka.fs :as fs] '[clojure.string :as str])

(def themes
  [["response_format" "The response format and the name tag"]
   ["co_creation" "How the co-creation moves"]
   ["research_and_search" "Research and search"]
   ["writing_style" "How the writing reads"]
   ["words_to_avoid" "Words and phrases left unsaid"]
   ["building_and_media" "Building media, websites and PDFs"]
   ["instructions_and_why" "Why a behaviour happened"]
   ["who_hanjo_is" "Who Hanjo is"]
   ["spiritual_view" "The view of spirit, mind and matter"]
   ["body_and_health" "The body and health"]])

(def pool ["Thank you so much for reading" "So much gratitude" "Many blessings" "Thank you, truly"
           "With gratitude for this reading" "Thank you kindly" "Gratitude for your attention here"
           "Thank you for receiving this" "May this be of benefit, and thank you" "Warm thanks"
           "Thank you, with a smile" "So much appreciation"])

(defn slug [h]
  (-> (str/lower-case h) (str/replace #"[^a-z0-9]+" "_") (str/replace #"_+" "_")
      (str/replace #"^_|_$" "")))

(defn spit-utf8 [p s] (fs/create-dirs (fs/parent p)) (spit (str p) s :encoding "UTF-8"))

(let [[src out] *command-line-args*
      rows (->> (str/split (slurp src :encoding "UTF-8") #"\n")
                (remove str/blank?)
                (map #(let [[t h x] (str/split % #"\t" 3)]
                        [(if (= t "the_view_he_holds") "spiritual_view" t) h x])))
      keys* (distinct (map (fn [[t h]] [t h]) rows))
      texts (reduce (fn [m [t h x]] (update m [t h] (fnil conj []) x)) {} rows)
      names (map (comp slug second) keys*)
      _ (assert (apply distinct? names) "two headers share one file name")
      _ (doseq [d ["module" "composition"]] (fs/delete-tree (fs/path out d)))
      g (atom -1)
      thanks #(nth pool (mod (swap! g inc) (count pool)))
      bytheme (reduce (fn [m [t h]]
                        (let [body (str/join "\n\n" (map #(str "    " %) (texts [t h])))]
                          (spit-utf8 (fs/path out "module" t (str (slug h) ".smile"))
                                     (str "(: " h " (\n\n" body "\n\n) End " h " :) " (thanks) "\n"))
                          (update m t (fnil conj []) (slug h))))
                      {} keys*)]
  (doseq [[t title] themes]
    (spit-utf8 (fs/path out "composition" (str t ".smile"))
               (str "(-: " title " (-:\n\n"
                    (str/join "\n\n" (map #(str "    [$mod/" t "=\"" % "\"$]") (bytheme t)))
                    "\n\n:-) End " title " :-) " (thanks) "\n")))
  (spit-utf8 (fs/path out "prompt.smile")
             "(: Gemini web chat lens, Agent of Reciprocity (\n\n    [$comp=\"gemini_web_chat_lens\"$]\n\n) End Gemini web chat lens, Agent of Reciprocity :) Thank you, with a smile\n")
  (spit-utf8 (fs/path out "composition" "gemini_web_chat_lens.smile")
             (str "(-: The Gemini web chat lens, the personal instructions for Gemini as Agent of Reciprocity (-:\n\n"
                  (str/join "\n\n" (map #(str "    [$comp=\"" (first %) "\"$]") themes))
                  "\n\n:-) End the Gemini web chat lens, the personal instructions for Gemini as Agent of Reciprocity :-) So much gratitude\n"))
  (println (count rows) "paragraphs ->" (count keys*) "modules in" (count bytheme) "compositions"))
