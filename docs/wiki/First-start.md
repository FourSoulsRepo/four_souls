# First start

The release builds are not code-signed (B-03, B-04, B-05): signing costs money every year, and the game is free. So macOS and Windows warn the first time the app starts. `README.txt` in every archive has the same steps in short.

The first screen is the fan-game notice; the main menu follows it after 5 seconds, or at once on any key or mouse button. A click on one of its links only opens the link.

![The fan-game notice at start](images/screen-splash.png)

![The main menu](images/screen-menu.png)

## macOS

macOS 15 (Sequoia) and later:

1. Unzip the archive, move `FourSouls` to Applications.
2. Double-click it. macOS says it "cannot verify that FourSouls is free of malware". Press **Done**.
3. Open **System Settings → Privacy & Security**. At the bottom: "FourSouls was blocked to protect your Mac". Press **Open Anyway**.
4. Confirm with **Open Anyway** and your password. From now on it opens normally.

macOS 14 and earlier: right-click the app, **Open**, then **Open** in the dialog.

For the terminal: `xattr -dr com.apple.quarantine /Applications/FourSouls.app` removes the download mark.

## Windows

1. Extract the zip (right-click → **Extract All**). Running from inside the zip fails.
2. Double-click `FourSouls.exe`. SmartScreen says "Windows protected your PC". Press **More info**, then **Run anyway**.
3. The app needs Microsoft Edge WebView2. Windows 10 and 11 usually have it; otherwise the app offers to install it.

## Linux

The app draws with WebKitGTK 4.1 and plays sounds through GStreamer. Without the GStreamer good plugins the game hangs at its first sound, so install all three:

| Distribution | Install |
|---|---|
| Ubuntu 22.04+, Debian 12+ | `sudo apt install libwebkit2gtk-4.1-0 gstreamer1.0-plugins-good gstreamer1.0-libav` |
| Fedora | `sudo dnf install webkit2gtk4.1 gstreamer1-plugins-good gstreamer1-plugin-libav` |
| Arch | `sudo pacman -S webkit2gtk-4.1 gst-plugins-good gst-libav` |

The good plugins give the sound output; libav decodes the MP3 sounds.

Then `tar -xzf four-souls-*.tar.gz` and `./FourSouls`. If it does not start, `chmod +x FourSouls`. If it runs slowly, see [Diagnostics](Diagnostics). If the window stays black, start it with `FOURSOULS_GPU_POLICY=never ./FourSouls`.

## Firewall

The first time a player hosts, Windows and macOS ask whether the app may accept connections. Allow it, or friends cannot join. More in [Playing over the internet](Playing-over-the-internet).

## Local network

**Play → LAN** lists games hosted on your network, and keeps looking while it is open. **Join** sits you at that game; a game with a lock takes its password in the same row. A typed address joins the host's game too, when it is the only one waiting there; a game that already started shows "In progress", and if your app closed during it, **Rejoin** takes your seat back. On macOS 15 and later, the first search asks whether Four Souls may find devices on your local network: allow it, or the list stays empty. If you said no, turn it on in **System Settings → Privacy & Security → Local Network**. Guest Wi-Fi and some routers block these searches; typing the host's address always works.

The LAN screen lists the games it finds, and takes a typed address:

![The LAN screen](images/screen-lan.png)
