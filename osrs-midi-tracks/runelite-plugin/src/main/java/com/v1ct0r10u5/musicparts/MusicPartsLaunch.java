package com.v1ct0r10u5.musicparts;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Command line entry, the same export the panel's Export all runs. Usage java -jar music-parts.jar <midi-folder> <out-folder> */
public final class MusicPartsLaunch
{
	static List<File> findMidis(File root)
	{
		if (!root.isDirectory()) return List.of();
		try (Stream<java.nio.file.Path> s = Files.walk(root.toPath()))
		{
			return s.map(java.nio.file.Path::toFile).filter(f -> f.getName().toLowerCase().matches(".*\\.midi?$"))
				.sorted((a, b) -> a.getName().compareToIgnoreCase(b.getName())).collect(Collectors.toList());
		}
		catch (IOException e) { return List.of(); }
	}

	public static void main(String[] args)
	{
		File out = new File(args[1]);
		int done = 0, failed = 0;
		for (File f : findMidis(new File(args[0])))
		{
			try
			{
				MidiParts m = new MidiParts(f);
				m.export(f, out);
				System.out.println(m.name + " " + m.parts.size() + " parts");
				done++;
			}
			catch (Exception e) { System.out.println(f.getName() + " unreadable " + e); failed++; }
		}
		System.out.println(done + " songs split, " + failed + " unreadable");
	}
}
