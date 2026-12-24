package com.v1ct0r10u5.musicparts;

import com.google.inject.Provides;
import java.awt.image.BufferedImage;
import javax.inject.Inject;
import net.runelite.client.config.ConfigManager;
import net.runelite.client.plugins.Plugin;
import net.runelite.client.plugins.PluginDescriptor;
import net.runelite.client.ui.ClientToolbar;
import net.runelite.client.ui.NavigationButton;
import net.runelite.client.util.ImageUtil;

@PluginDescriptor(name = "Music Parts", description = "Every OSRS song split into its instruments, solo or mute each part, export MIDI, JSON and CSV", tags = {"music", "midi", "tracks"})
public class MusicPartsPlugin extends Plugin
{
	@Inject private ClientToolbar clientToolbar;
	@Inject private MusicPartsConfig config;
	private MusicPartsPanel panel;
	private NavigationButton button;

	@Override
	protected void startUp()
	{
		panel = new MusicPartsPanel(config);
		BufferedImage icon = ImageUtil.loadImageResource(getClass(), "icon.png");
		button = NavigationButton.builder().tooltip("Music Parts").icon(icon).priority(7).panel(panel).build();
		clientToolbar.addNavigation(button);
	}

	@Override
	protected void shutDown()
	{
		clientToolbar.removeNavigation(button);
		panel.stop();
	}

	@Provides
	MusicPartsConfig provideConfig(ConfigManager configManager) { return configManager.getConfig(MusicPartsConfig.class); }
}
