package com.v1ct0r10u5.musicparts;

import net.runelite.client.config.Config;
import net.runelite.client.config.ConfigGroup;
import net.runelite.client.config.ConfigItem;

@ConfigGroup("musicparts")
public interface MusicPartsConfig extends Config
{
	@ConfigItem(keyName = "midiFolder", name = "MIDI folder", description = "Folder holding the downloaded OSRS MIDI files", position = 1)
	default String midiFolder() { return "D:\\osrs"; }

	@ConfigItem(keyName = "outputFolder", name = "Parts folder", description = "Folder the split parts are written into", position = 2)
	default String outputFolder() { return "D:\\osrs\\midi-tracks"; }
}
