package com.v1ct0r10u5.musicparts;

import java.io.File;
import java.util.List;
import javax.sound.midi.*;
import javax.sound.sampled.*;

/** Renders every song in a folder with 808 drums and bass to WAV, through Java's own software synthesizer. Usage Demo808 <midi-folder> <wav-folder> */
public final class Demo808
{
	public static void render(MidiParts m, File wav) throws Exception
	{
		Sequence seq = m.playable(true);
		Synthesizer synth = MidiSystem.getSynthesizer();
		AudioFormat fmt = new AudioFormat(44100, 16, 2, true, false);
		AudioInputStream stream = (AudioInputStream) synth.getClass().getMethod("openStream", AudioFormat.class, java.util.Map.class).invoke(synth, fmt, null);
		Receiver rx = synth.getReceiver();
		double usPerTick = 500000.0 / seq.getResolution();
		java.util.List<MidiEvent> all = new java.util.ArrayList<>();
		for (Track t : seq.getTracks()) for (int i = 0; i < t.size(); i++) all.add(t.get(i));
		all.sort(java.util.Comparator.comparingLong(MidiEvent::getTick));
		long lastTick = 0; double us = 0;
		for (MidiEvent e : all)
		{
			us += (e.getTick() - lastTick) * usPerTick;
			lastTick = e.getTick();
			MidiMessage msg = e.getMessage();
			if (msg instanceof MetaMessage && ((MetaMessage) msg).getType() == 0x51)
			{
				byte[] d = ((MetaMessage) msg).getData();
				usPerTick = ((d[0] & 255) << 16 | (d[1] & 255) << 8 | (d[2] & 255)) / (double) seq.getResolution();
			}
			else if (!(msg instanceof MetaMessage)) rx.send(msg, (long) us);
		}
		long frames = (long) ((us / 1e6 + 2.2) * fmt.getFrameRate());
		AudioSystem.write(new AudioInputStream(stream, fmt, frames), AudioFileFormat.Type.WAVE, wav);
		synth.close();
	}

	public static void main(String[] args) throws Exception
	{
		File out = new File(args[1]);
		out.mkdirs();
		List<File> songs = MusicPartsLaunch.findMidis(new File(args[0]));
		for (File f : songs)
		{
			MidiParts m = new MidiParts(f);
			render(m, new File(out, m.name + " 808.wav"));
			System.out.println(m.name + " 808.wav");
		}
	}
}
