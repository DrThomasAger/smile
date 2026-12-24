package com.v1ct0r10u5.musicparts;

import net.runelite.client.RuneLite;
import net.runelite.client.externalplugins.ExternalPluginManager;

/** Opens RuneLite with Music Parts loaded, for running from the IDE or the shaded jar. */
public class MusicPartsTest
{
	public static void main(String[] args) throws Exception
	{
		ExternalPluginManager.loadBuiltin(MusicPartsPlugin.class);
		RuneLite.main(args);
	}
}
