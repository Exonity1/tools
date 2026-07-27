# Tools Collection 🛠️

Welcome to the **Tools Collection** repository! This is a monorepo that houses a suite of handy, lightweight web utilities, all accessible from a central launchpad. 

## 🌟 Available Tools

This repository includes the following tools:

- **[MP3 Editor](./MP3Editor/)**: Edit, trim, and modify your MP3 files directly in your web browser.
- **[MP3 Edit](./mp3edit/)**: An alternative lightweight audio editor for quick MP3 manipulations on the go.
- **[MP4 to MP3](./MP4TOMP3/)**: Extract high-quality audio from your video files effortlessly with this converter.
- **[AVI to MP4](./avi2mp4/)**: Convert older AVI video formats into the widely supported modern MP4 format.
- **[Minecraft Colors](./MinecraftColorCodes/)**: A quick and interactive reference guide for Minecraft text formatting and color codes.

## 🚀 Deployment (GitHub Pages)

This monorepo is structured specifically to be easily deployed via **GitHub Pages**. 

The root directory contains a modern `index.html` file that serves as a beautiful dashboard linking to all individual tools. 

To host it yourself:
1. Fork or clone this repository.
2. Go to your repository **Settings** > **Pages**.
3. Under **Build and deployment**, set the Source to **Deploy from a branch**.
4. Select the `main` branch and the `/ (root)` folder.
5. Save, and your collection of tools will be live shortly!

## 💻 Tech Stack
All the applications within this collection are built primarily with frontend web technologies:
- HTML5
- CSS3
- JavaScript (Vanilla & various lightweight libraries depending on the tool)

## 📁 Repository Structure
```
tools/
├── MP3Editor/             # MP3 Editor application
├── MP4TOMP3/              # Video to Audio converter
├── MinecraftColorCodes/   # Formatting reference tool
├── avi2mp4/               # Video format converter
├── mp3edit/               # Alternative MP3 tool
├── index.html             # The main launchpad dashboard
└── README.md              # You are here
```