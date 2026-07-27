# 🎧 TagMaster Pro

**TagMaster Pro** is a desktop-grade, client-side web application for editing MP3 audio and metadata. It combines a dynamic waveform visualizer, sample-accurate cutting/trimming capabilities, real-time audio effects processing, and a comprehensive ID3v2 tag editor (complete with album cover art upload)—all running **100% in your browser** with zero server-side processing.

---

## ✨ Features

- **📊 Waveform Audio Editor**:
  - Powered by **WaveSurfer.js v7**.
  - Interactive zooming for precise sample analysis.
  - Draggable and resizable selection region.
  - Time indicators (Current Playhead, Selection Start, Selection End, Selection Length).
  
- **✂️ Sample-Accurate Cutting & Splicing**:
  - **Trim Selection**: Keep only the selected audio segment, discarding the rest.
  - **Cut Selection**: Remove the selected audio segment, seamlessly splicing the preceding and succeeding parts.
  - **Non-Destructive Reset**: Instant "Reset Edits" button to restore the original file if you make a mistake.

- **🎛️ Audio Effects & Envelopes**:
  - **Fades**: Adjustable Fade-In (start) and Fade-Out (end) envelopes (0–10 seconds).
  - **Volume Gain**: Boost or attenuate audio volume (0% to 300%).
  - **Speed Adjustments**: Modify playback speed (0.5x to 2.0x) with the option to bake the speed changes directly into the rendered MP3.

- **🏷️ ID3v2 Metadata Editor**:
  - **Automatic Tag Parsing**: Uses `jsmediatags` to read and display existing tags (Track Title, Artist, Album, Year, Track #, Genre, Comments) and cover art immediately when a file is imported.
  - **Cover Art Uploader**: View, drag-and-drop, upload, or remove album cover art (JPEG/PNG).
  - **Smart Naming**: Saves the exported MP3 file named directly after your entered Track Title.

- **⚡ High-Performance Background Rendering**:
  - Splicing and effects are rendered in hardware-accelerated code via the Web Audio API's `OfflineAudioContext`.
  - MP3 encoding is performed in a background **Web Worker** using `lamejs` so that the main browser thread never freezes or lags.
  - Displays a clean visual progress indicator with cancel capabilities.

- **🎨 Premium Glassmorphic Design**:
  - Modern dark-themed dashboard with glowing elements, smooth transitions, custom ranges, and responsive layouts.

---

## 🛠️ Technical Stack & Libraries

- **WaveSurfer.js v7** & **Regions Plugin**: Waveform visualization, playback speed controls, and timeline selection.
- **jsmediatags**: Fast, async binary parsing of ID3 tags and embedded album art.
- **browser-id3-writer**: High-performance writing of ID3v2.3 tags (including APIC cover art frames) into raw ArrayBuffers.
- **lamejs**: Pure JavaScript port of the LAME MP3 encoder running in a separate Web Worker thread.
- **Web Audio API**: Decodes files to PCM, runs the offline render pipeline, and automates volume/fade gain nodes.

---

## 🚀 Running Locally

Because the application uses Web Workers and loads dependencies via CDNs, modern browsers enforce CORS security policies when opening files via the `file://` protocol. 

To run the application locally, start a simple local web server:

### Python 3 (Recommended)
Open a terminal in the project directory and run:
```bash
python -m http.server 8000
```
Then, open your browser and navigate to:
👉 **[http://localhost:8000](http://localhost:8000)**

### Node.js (Alternative)
If you have Node.js installed, you can use `npx` to start a server:
```bash
npx http-server -p 8000
```
Then, open your browser and navigate to:
👉 **[http://localhost:8000](http://localhost:8000)**

---

## 📖 How to Use

1. **Import File**: Drag and drop an `.mp3` file into the upload zone or click to select one from your computer.
2. **Preview & Zoom**: Play the audio. Use the zoom slider to expand the waveform timeline for precision.
3. **Set Selection**: Drag and resize the purple selection box to choose the range you want to modify. Toggle **Loop Selection** to repeat-play just that segment.
4. **Edit Audio**:
   - Click **Trim Selection** to keep only the selected part.
   - Click **Cut Selection** to delete the selected part.
   - Click **Reset Edits** at any time to revert back to the original audio.
5. **Adjust Effects**: Use the input boxes to set Fade-in/Fade-out lengths, volume level, or playback speed.
6. **Set Metadata**: Fill out the ID3 tag form. Drag an image onto the album art box or click to select a new cover photo.
7. **Export & Download**: Click **Save & Export MP3**. The progress ring will track encoding, and your newly edited and tagged MP3 will start downloading automatically, named after the Track Title!
