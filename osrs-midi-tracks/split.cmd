@echo off
rem Splits every MIDI under the folder given first into parts and formats, written to the folder given second.
rem The first run fetches Clojure 1.12 beside this file from Maven Central. Java 11 or later runs it.
set H=%~dp0
set M=https://repo1.maven.org/maven2/org/clojure
if not exist "%H%clojure-1.12.0.jar" curl -sSfo "%H%clojure-1.12.0.jar" %M%/clojure/1.12.0/clojure-1.12.0.jar
if not exist "%H%spec.alpha-0.5.238.jar" curl -sSfo "%H%spec.alpha-0.5.238.jar" %M%/spec.alpha/0.5.238/spec.alpha-0.5.238.jar
if not exist "%H%core.specs.alpha-0.4.74.jar" curl -sSfo "%H%core.specs.alpha-0.4.74.jar" %M%/core.specs.alpha/0.4.74/core.specs.alpha-0.4.74.jar
java -cp "%H%clojure-1.12.0.jar;%H%spec.alpha-0.5.238.jar;%H%core.specs.alpha-0.4.74.jar" clojure.main "%H%split.clj" %1 %2
