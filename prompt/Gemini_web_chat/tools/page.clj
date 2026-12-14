;; Builds the single page reader of the lens from tools/viewer-template.html.
;; bb tools/page.clj . "viewer/Gemini Web Chat Lens.html"
(require '[babashka.fs :as fs] '[clojure.string :as str])

(defn esc [s] (str/escape s {\& "&amp;" \< "&lt;" \> "&gt;" \" "&quot;" \' "&#x27;"}))
(defn rd [& p] (slurp (str (apply fs/path p)) :encoding "UTF-8"))

(let [[root out] *command-line-args*
      order (map second (re-seq #"\$comp=\"(\w+)\"" (rd root "composition" "gemini_web_chat_lens.smile")))
      secs (for [c order
                 :let [txt (rd root "composition" (str c ".smile"))]]
             [c (second (re-find #"^\(-: (.*?) \(-:" txt))
              (for [[_ folder name] (re-seq #"\[\$mod/(\w+)=\"(\w+)\"\$\]" txt)
                    :let [m (rd root "module" folder (str name ".smile"))
                          body (-> m (str/split #"\(\n" 2) second)
                          body (subs body 0 (str/last-index-of body "\n) End"))
                          body (str/replace body #"^\n+|\n+$" "")]]
                [(second (re-find #"^\(: (.*?) \(\n" m))
                 (keep #(not-empty (str/trim %)) (str/split body #"\n\n"))
                 (str "module/" folder "/" name ".smile")])])
      total (reduce + (map (comp count #(nth % 2)) secs))
      toc (apply str (for [[c t ms] secs] (str "<a href=\"#" c "\"><span>" (esc t) "</span><em>" (count ms) "</em></a>")))
      body (apply str
                  (for [[c t ms] secs]
                    (str "<section id=\"" c "\"><h2><span class=\"f\">(-:</span> " (esc t) " <span class=\"f\">(-:</span></h2>"
                         (apply str (for [[h ps p] ms]
                                      (str "<article><h3><span class=\"f\">(:</span> " (esc h) " <span class=\"f\">(</span></h3>"
                                           (apply str (map #(str "<p>" (esc %) "</p>") ps))
                                           "<footer><span class=\"f\">)</span> End " (esc h) " <span class=\"f\">:)</span><code>" p "</code></footer></article>")))
                         "<p class=\"end\"><span class=\"f\">:-)</span> End " (esc t) " <span class=\"f\">:-)</span></p></section>")))
      page (-> (rd root "tools" "viewer-template.html")
               (str/replace "@@TOTAL@@" (str total))
               (str/replace "@@TOC@@" toc)
               (str/replace "@@BODY@@" body))]
  (spit out page :encoding "UTF-8")
  (println total))
