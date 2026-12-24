package com.v1ct0r10u5.musicparts;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.*;
import javax.sound.midi.*;

/** Reads a MIDI file into parts, one per track and channel pair, and writes each part in several formats. */
public final class MidiParts
{
	static final String[] GM = {
		"Acoustic Grand Piano","Bright Acoustic Piano","Electric Grand Piano","Honky-tonk Piano","Electric Piano 1","Electric Piano 2","Harpsichord","Clavinet",
		"Celesta","Glockenspiel","Music Box","Vibraphone","Marimba","Xylophone","Tubular Bells","Dulcimer",
		"Drawbar Organ","Percussive Organ","Rock Organ","Church Organ","Reed Organ","Accordion","Harmonica","Tango Accordion",
		"Acoustic Guitar Nylon","Acoustic Guitar Steel","Electric Guitar Jazz","Electric Guitar Clean","Electric Guitar Muted","Overdriven Guitar","Distortion Guitar","Guitar Harmonics",
		"Acoustic Bass","Electric Bass Finger","Electric Bass Pick","Fretless Bass","Slap Bass 1","Slap Bass 2","Synth Bass 1","Synth Bass 2",
		"Violin","Viola","Cello","Contrabass","Tremolo Strings","Pizzicato Strings","Orchestral Harp","Timpani",
		"String Ensemble 1","String Ensemble 2","Synth Strings 1","Synth Strings 2","Choir Aahs","Voice Oohs","Synth Choir","Orchestra Hit",
		"Trumpet","Trombone","Tuba","Muted Trumpet","French Horn","Brass Section","Synth Brass 1","Synth Brass 2",
		"Soprano Sax","Alto Sax","Tenor Sax","Baritone Sax","Oboe","English Horn","Bassoon","Clarinet",
		"Piccolo","Flute","Recorder","Pan Flute","Blown Bottle","Shakuhachi","Whistle","Ocarina",
		"Lead Square","Lead Sawtooth","Lead Calliope","Lead Chiff","Lead Charang","Lead Voice","Lead Fifths","Lead Bass",
		"Pad New Age","Pad Warm","Pad Polysynth","Pad Choir","Pad Bowed","Pad Metallic","Pad Halo","Pad Sweep",
		"FX Rain","FX Soundtrack","FX Crystal","FX Atmosphere","FX Brightness","FX Goblins","FX Echoes","FX Sci-fi",
		"Sitar","Banjo","Shamisen","Koto","Kalimba","Bagpipe","Fiddle","Shanai",
		"Tinkle Bell","Agogo","Steel Drums","Woodblock","Taiko Drum","Melodic Tom","Synth Drum","Reverse Cymbal",
		"Guitar Fret Noise","Breath Noise","Seashore","Bird Tweet","Telephone Ring","Helicopter","Applause","Gunshot"};
	static final String[] NOTE = {"C","C#","D","D#","E","F","F#","G","G#","A","A#","B"};

	public static final class Note { int part, pitch, velocity; long start, end; }

	public static final class Part
	{
		public final int track, channel, program;
		public final String instrument;
		public final List<Note> notes = new ArrayList<>();
		Part(int track, int channel, int program)
		{
			this.track = track; this.channel = channel; this.program = program;
			this.instrument = channel == 9 ? "Drums" : GM[program];
		}
		public String label(int i) { return String.format("%02d-%s", i + 1, instrument); }
	}

	public final String name;
	public final Sequence source;
	public final List<Part> parts = new ArrayList<>();
	public final List<MidiEvent> conductor = new ArrayList<>();
	public final long[][] tempos;

	public MidiParts(File f) throws InvalidMidiDataException, IOException
	{
		name = f.getName().replaceAll("(?i)\\.midi?$", "");
		source = MidiSystem.getSequence(f);
		Map<String, Part> byKey = new LinkedHashMap<>();
		TreeMap<Long, Long> tempo = new TreeMap<>();
		tempo.put(0L, 500000L);
		Track[] tracks = source.getTracks();
		for (int t = 0; t < tracks.length; t++)
		{
			int[] program = new int[16];
			Map<Integer, Deque<long[]>> open = new HashMap<>();
			List<MidiEvent> evs = new ArrayList<>();
			for (int i = 0; i < tracks[t].size(); i++) evs.add(tracks[t].get(i));
			evs.sort(Comparator.comparingLong(MidiEvent::getTick));
			for (MidiEvent e : evs)
			{
				MidiMessage m = e.getMessage();
				if (m instanceof MetaMessage)
				{
					MetaMessage mm = (MetaMessage) m;
					int type = mm.getType();
					if (type == 0x51 || type == 0x58 || type == 0x59) conductor.add(e);
					if (type == 0x51)
					{
						byte[] d = mm.getData();
						tempo.put(e.getTick(), (long) ((d[0] & 255) << 16 | (d[1] & 255) << 8 | (d[2] & 255)));
					}
					continue;
				}
				if (!(m instanceof ShortMessage)) continue;
				ShortMessage sm = (ShortMessage) m;
				int ch = sm.getChannel(), cmd = sm.getCommand(), key = ch * 128 + sm.getData1();
				if (cmd == ShortMessage.PROGRAM_CHANGE) program[ch] = sm.getData1();
				else if (cmd == ShortMessage.NOTE_ON && sm.getData2() > 0)
					open.computeIfAbsent(key, k -> new ArrayDeque<>()).add(new long[]{e.getTick(), sm.getData2()});
				else if (cmd == ShortMessage.NOTE_OFF || cmd == ShortMessage.NOTE_ON)
				{
					Deque<long[]> q = open.get(key);
					if (q == null || q.isEmpty()) continue;
					long[] on = q.poll();
					final int tt = t, prog = program[ch];
					Part p = byKey.computeIfAbsent(tt + ":" + ch, k -> new Part(tt, ch, prog));
					Note n = new Note();
					n.pitch = sm.getData1(); n.velocity = (int) on[1]; n.start = on[0]; n.end = e.getTick();
					p.notes.add(n);
				}
			}
		}
		parts.addAll(byKey.values());
		for (int i = 0; i < parts.size(); i++) for (Note n : parts.get(i).notes) n.part = i + 1;
		tempos = tempo.entrySet().stream().map(x -> new long[]{x.getKey(), x.getValue()}).toArray(long[][]::new);
	}

	public long millis(long tick)
	{
		double us = 0; int ppq = source.getResolution();
		for (int i = 0; i < tempos.length; i++)
		{
			long from = tempos[i][0], to = i + 1 < tempos.length ? Math.min(tempos[i + 1][0], tick) : tick;
			if (to <= from) break;
			us += (double) (to - from) * tempos[i][1] / ppq;
		}
		return Math.round(us / 1000);
	}

	/** One sequence holding every part as its own track, so a sequencer can solo or mute each. */
	public Sequence playable() throws InvalidMidiDataException { return playable(false); }

	/** 808 sets the drum channel to the TR-808 kit (program 25) and every bass part to Synth Bass 2 (program 39). */
	static int program808(Part p) { return p.channel == 9 ? 25 : (p.program >= 32 && p.program <= 39 ? 39 : p.program); }

	public Sequence playable(boolean eightOhEight) throws InvalidMidiDataException
	{
		Sequence s = new Sequence(source.getDivisionType(), source.getResolution());
		for (Part p : parts) fill(s.createTrack(), p, eightOhEight);
		Track c = s.createTrack();
		for (MidiEvent e : conductor) c.add(new MidiEvent(e.getMessage(), e.getTick()));
		return s;
	}

	private void fill(Track tr, Part p) throws InvalidMidiDataException { fill(tr, p, false); }

	private void fill(Track tr, Part p, boolean eightOhEight) throws InvalidMidiDataException
	{
		byte[] nm = p.instrument.getBytes(StandardCharsets.US_ASCII);
		tr.add(new MidiEvent(new MetaMessage(0x03, nm, nm.length), 0));
		if (eightOhEight) tr.add(new MidiEvent(new ShortMessage(ShortMessage.PROGRAM_CHANGE, p.channel, program808(p), 0), 0));
		else if (p.channel != 9) tr.add(new MidiEvent(new ShortMessage(ShortMessage.PROGRAM_CHANGE, p.channel, p.program, 0), 0));
		for (Note n : p.notes)
		{
			tr.add(new MidiEvent(new ShortMessage(ShortMessage.NOTE_ON, p.channel, n.pitch, n.velocity), n.start));
			tr.add(new MidiEvent(new ShortMessage(ShortMessage.NOTE_OFF, p.channel, n.pitch, 0), n.end));
		}
	}

	static String noteName(int p) { return NOTE[p % 12] + (p / 12 - 1); }
	static String q(String s) { return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\""; }

	/** Writes parts/NN-Instrument.mid, song.json, notes.csv, parts.csv and original.mid into out/name. */
	public File export(File original, File outRoot) throws IOException, InvalidMidiDataException
	{
		File dir = new File(outRoot, name.replaceAll("[^A-Za-z0-9 _-]", "").trim());
		File partsDir = new File(dir, "parts");
		partsDir.mkdirs();
		StringBuilder pcsv = new StringBuilder("part,label,instrument,gm_program,channel,source_track,notes,lowest,highest\n");
		StringBuilder pjson = new StringBuilder();
		for (int i = 0; i < parts.size(); i++)
		{
			Part p = parts.get(i);
			Sequence s = new Sequence(source.getDivisionType(), source.getResolution());
			Track tr = s.createTrack();
			for (MidiEvent e : conductor) tr.add(new MidiEvent(e.getMessage(), e.getTick()));
			fill(tr, p);
			MidiSystem.write(s, 1, new File(partsDir, p.label(i) + ".mid"));
			int lo = p.notes.stream().mapToInt(n -> n.pitch).min().orElse(0), hi = p.notes.stream().mapToInt(n -> n.pitch).max().orElse(0);
			pcsv.append(i + 1).append(',').append(q(p.label(i))).append(',').append(q(p.instrument)).append(',').append(p.program).append(',')
				.append(p.channel + 1).append(',').append(p.track).append(',').append(p.notes.size()).append(',').append(noteName(lo)).append(',').append(noteName(hi)).append('\n');
			if (i > 0) pjson.append(',');
			pjson.append("{\"part\":").append(i + 1).append(",\"label\":").append(q(p.label(i))).append(",\"instrument\":").append(q(p.instrument))
				.append(",\"program\":").append(p.program).append(",\"channel\":").append(p.channel + 1).append(",\"notes\":").append(p.notes.size()).append('}');
		}
		List<Note> all = new ArrayList<>();
		parts.forEach(p -> all.addAll(p.notes));
		all.sort(Comparator.<Note>comparingLong(n -> n.start).thenComparingInt(n -> n.pitch));
		StringBuilder ncsv = new StringBuilder("part,instrument,pitch,name,velocity,start_tick,end_tick,start_ms,end_ms\n");
		StringBuilder njson = new StringBuilder();
		long len = 0;
		for (Note n : all)
		{
			long s0 = millis(n.start), s1 = millis(n.end);
			len = Math.max(len, s1);
			ncsv.append(n.part).append(',').append(q(parts.get(n.part - 1).instrument)).append(',').append(n.pitch).append(',').append(noteName(n.pitch)).append(',')
				.append(n.velocity).append(',').append(n.start).append(',').append(n.end).append(',').append(s0).append(',').append(s1).append('\n');
			if (njson.length() > 0) njson.append(',');
			njson.append("{\"part\":").append(n.part).append(",\"pitch\":").append(n.pitch).append(",\"name\":").append(q(noteName(n.pitch)))
				.append(",\"velocity\":").append(n.velocity).append(",\"start\":").append(n.start).append(",\"end\":").append(n.end)
				.append(",\"start_ms\":").append(s0).append(",\"end_ms\":").append(s1).append('}');
		}
		StringBuilder tj = new StringBuilder();
		for (long[] t : tempos) tj.append(tj.length() > 0 ? "," : "").append("{\"tick\":").append(t[0]).append(",\"bpm\":").append(Math.round(6e9 / t[1]) / 100.0).append('}');
		String json = "{\"song\":" + q(name) + ",\"ticks_per_quarter\":" + source.getResolution() + ",\"tempo_map\":[" + tj + "],\"length_ms\":" + len
			+ ",\"parts\":[" + pjson + "],\"notes\":[" + njson + "]}";
		Files.write(new File(dir, "song.json").toPath(), json.getBytes(StandardCharsets.UTF_8));
		Files.write(new File(dir, "notes.csv").toPath(), ncsv.toString().getBytes(StandardCharsets.UTF_8));
		Files.write(new File(dir, "parts.csv").toPath(), pcsv.toString().getBytes(StandardCharsets.UTF_8));
		Files.copy(original.toPath(), new File(dir, "original.mid").toPath(), StandardCopyOption.REPLACE_EXISTING);
		MidiSystem.write(playable(true), 1, new File(dir, "song-808.mid"));
		return dir;
	}
}
