package com.v1ct0r10u5.musicparts;

import java.awt.*;
import java.io.File;
import java.util.*;
import java.util.List;
import java.util.stream.Collectors;
import javax.sound.midi.*;
import javax.swing.*;
import net.runelite.client.ui.ColorScheme;
import net.runelite.client.ui.PluginPanel;

/** Song list, a row per instrument with Solo and Mute, Play, Stop, Export and Export all. */
public class MusicPartsPanel extends PluginPanel
{
	private final MusicPartsConfig config;
	private final DefaultListModel<File> songs = new DefaultListModel<>();
	private final JList<File> list = new JList<>(songs);
	private final JTextField filter = new JTextField();
	private final JPanel partsBox = new JPanel(new GridLayout(0, 1, 0, 2));
	private final JLabel status = new JLabel(" ");
	private final JCheckBox eight = new JCheckBox("808");
	private Sequencer sequencer;
	private MidiParts current;
	private File currentFile;
	private List<File> allSongs = new ArrayList<>();

	public MusicPartsPanel(MusicPartsConfig config)
	{
		super(false);
		this.config = config;
		setLayout(new BorderLayout(0, 6));
		setBackground(ColorScheme.DARK_GRAY_COLOR);

		JPanel top = new JPanel(new BorderLayout(0, 4));
		JButton scan = new JButton("Scan");
		scan.setToolTipText("Read every MIDI in the MIDI folder from the plugin settings");
		scan.addActionListener(e -> scan());
		filter.setToolTipText("Type part of a song name");
		filter.getDocument().addDocumentListener((SimpleDoc) this::applyFilter);
		top.add(scan, BorderLayout.NORTH);
		top.add(filter, BorderLayout.SOUTH);

		list.setCellRenderer((l, f, i, sel, focus) -> {
			JLabel c = new JLabel(f.getName().replaceAll("(?i)\\.midi?$", ""));
			c.setOpaque(true);
			c.setForeground(Color.WHITE);
			c.setBorder(BorderFactory.createEmptyBorder(2, 4, 2, 4));
			c.setBackground(sel ? ColorScheme.BRAND_ORANGE.darker() : ColorScheme.DARKER_GRAY_COLOR);
			return c;
		});
		list.addListSelectionListener(e -> { if (!e.getValueIsAdjusting() && list.getSelectedValue() != null) open(list.getSelectedValue()); });
		JScrollPane songScroll = new JScrollPane(list);
		songScroll.setPreferredSize(new Dimension(0, 222));

		eight.setToolTipText("Play with the TR-808 drum kit and 808 synth bass");
		eight.setForeground(Color.WHITE);
		eight.setOpaque(false);
		JPanel controls = new JPanel(new GridLayout(3, 2, 4, 4));
		controls.add(button("Play", "Play the song with the parts as set below", this::play));
		controls.add(button("Stop", "Stop playing", this::stop));
		controls.add(button("Export", "Write this song's parts as MIDI, JSON and CSV into the parts folder", this::export));
		controls.add(button("Export all", "Write every song's parts into the parts folder", this::exportAll));
		controls.add(eight);
		controls.add(button("Next song", "Play the next song in the list", this::next));

		JPanel upper = new JPanel(new BorderLayout(0, 6));
		upper.add(songScroll, BorderLayout.CENTER);
		upper.add(controls, BorderLayout.SOUTH);
		JPanel middle = new JPanel(new BorderLayout(0, 6));
		middle.add(upper, BorderLayout.NORTH);
		JPanel partsTop = new JPanel(new BorderLayout());
		partsTop.add(partsBox, BorderLayout.NORTH);
		middle.add(new JScrollPane(partsTop), BorderLayout.CENTER);
		status.setForeground(Color.WHITE);
		partsBox.setBackground(ColorScheme.DARKER_GRAY_COLOR);
		partsTop.setBackground(ColorScheme.DARKER_GRAY_COLOR);

		add(top, BorderLayout.NORTH);
		add(middle, BorderLayout.CENTER);
		add(status, BorderLayout.SOUTH);
		SwingUtilities.invokeLater(this::scan);
	}

	interface SimpleDoc extends javax.swing.event.DocumentListener
	{
		void update();
		default void insertUpdate(javax.swing.event.DocumentEvent e) { update(); }
		default void removeUpdate(javax.swing.event.DocumentEvent e) { update(); }
		default void changedUpdate(javax.swing.event.DocumentEvent e) { update(); }
	}

	private JButton button(String name, String tip, Runnable r)
	{
		JButton b = new JButton(name);
		b.setToolTipText(tip);
		b.addActionListener(e -> r.run());
		return b;
	}

	private void scan()
	{
		File root = new File(config.midiFolder());
		allSongs = MusicPartsLaunch.findMidis(root);
		applyFilter();
		status.setText(allSongs.size() + " songs in " + root);
	}

	private void applyFilter()
	{
		String f = filter.getText().toLowerCase(Locale.ROOT);
		songs.clear();
		allSongs.stream().filter(s -> s.getName().toLowerCase(Locale.ROOT).contains(f)).forEach(songs::addElement);
	}

	private void open(File f)
	{
		stop();
		partsBox.removeAll();
		try
		{
			current = new MidiParts(f);
			currentFile = f;
			for (int i = 0; i < current.parts.size(); i++)
			{
				MidiParts.Part p = current.parts.get(i);
				final int idx = i;
				JPanel row = new JPanel(new BorderLayout());
				row.setBackground(ColorScheme.DARKER_GRAY_COLOR);
				row.setBorder(BorderFactory.createEmptyBorder(0, 4, 0, 0));
				JLabel name = new JLabel(p.label(i) + "  " + p.notes.size());
				name.setForeground(Color.WHITE);
				name.setToolTipText(p.instrument + ", channel " + (p.channel + 1) + ", " + p.notes.size() + " notes");
				row.add(name, BorderLayout.CENTER);
				JPanel toggles = new JPanel(new GridLayout(1, 2));
				JToggleButton solo = new JToggleButton("S"), mute = new JToggleButton("M");
				solo.setToolTipText("Solo this part");
				mute.setToolTipText("Mute this part");
				solo.addActionListener(e -> { if (sequencer != null) sequencer.setTrackSolo(idx, solo.isSelected()); });
				mute.addActionListener(e -> { if (sequencer != null) sequencer.setTrackMute(idx, mute.isSelected()); });
				solo.putClientProperty("idx", idx);
				mute.putClientProperty("idx", idx);
				toggles.add(solo);
				toggles.add(mute);
				row.add(toggles, BorderLayout.EAST);
				partsBox.add(row);
			}
			status.setText(current.parts.size() + " parts in " + current.name);
		}
		catch (Exception ex)
		{
			current = null;
			status.setText("Unreadable MIDI " + f.getName());
		}
		partsBox.revalidate();
		partsBox.repaint();
	}

	private void play()
	{
		if (current == null) return;
		try
		{
			stop();
			sequencer = MidiSystem.getSequencer();
			sequencer.open();
			sequencer.setSequence(current.playable(eight.isSelected()));
			for (Component row : partsBox.getComponents())
				for (Component c : ((JPanel) ((JPanel) row).getComponent(1)).getComponents())
				{
					JToggleButton t = (JToggleButton) c;
					int idx = (int) t.getClientProperty("idx");
					if (t.getText().equals("S")) sequencer.setTrackSolo(idx, t.isSelected());
					else sequencer.setTrackMute(idx, t.isSelected());
				}
			sequencer.start();
			status.setText("Playing " + current.name + (eight.isSelected() ? " with 808" : ""));
		}
		catch (Exception ex)
		{
			status.setText("Playback unavailable on this machine");
		}
	}

	private void next()
	{
		if (songs.isEmpty()) return;
		list.setSelectedIndex((list.getSelectedIndex() + 1) % songs.size());
		play();
	}

	void stop()
	{
		if (sequencer != null)
		{
			sequencer.stop();
			sequencer.close();
			sequencer = null;
		}
	}

	private void export()
	{
		if (current == null) return;
		try
		{
			File dir = current.export(currentFile, new File(config.outputFolder()));
			status.setText("Wrote " + current.parts.size() + " parts to " + dir);
		}
		catch (Exception ex)
		{
			status.setText("Export failed for " + current.name);
		}
	}

	private void exportAll()
	{
		List<File> todo = new ArrayList<>(allSongs);
		File out = new File(config.outputFolder());
		new SwingWorker<String, Void>()
		{
			@Override
			protected String doInBackground()
			{
				int done = 0, failed = 0;
				for (File f : todo)
				{
					try { new MidiParts(f).export(f, out); done++; }
					catch (Exception ex) { failed++; }
				}
				return "Wrote " + done + " songs to " + out + (failed > 0 ? ", " + failed + " unreadable" : "");
			}
			@Override
			protected void done() { try { status.setText(get()); } catch (Exception ignored) { } }
		}.execute();
		status.setText("Writing " + todo.size() + " songs");
	}

	static String names(List<File> fs) { return fs.stream().map(File::getName).collect(Collectors.joining(",")); }
}
