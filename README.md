# TubeShelf

TubeShelf is a Chrome extension designed to help users save and organize YouTube videos into structured categories for later access.

It removes the need for bookmarks, notes, or scattered links by providing a focused, in-browser video library.

---

## Overview

TubeShelf allows users to store YouTube links and classify them into predefined categories such as Project, Study, and Watch Later. The extension operates directly within the browser, offering quick access without disrupting workflow.

---

## Features

* Save YouTube videos using a URL
* Assign videos to categories:

  * Project
  * Study
  * Watch Later
* Lightweight popup interface
* Fast and minimal interaction design
* Persistent storage within the browser

---

## Tech Stack

* HTML
* CSS
* JavaScript
* Chrome Extension APIs (Manifest v3)

---

## Project Structure

```
tubeshelf/
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── popup/
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── background.js
├── content.js
├── content.css
└── manifest.json
```

---

## Installation

1. Clone the repository

```bash
git clone https://github.com/your-username/tubeshelf.git
```

2. Open Chrome and go to:

```
chrome://extensions/
```

3. Enable Developer Mode

4. Click "Load unpacked"

5. Select the project folder

---

## Usage

* Open the extension popup
* Paste a YouTube URL
* (Optional) Add a custom title
* Select a category
* Click Add

The video will be stored and accessible within the extension.

---

## Future Improvements

* Search and filtering functionality
* Edit and delete saved entries
* Drag-and-drop organization
* Sync across devices
* Improved UI/UX

---

## Author

[Yash Raj Yadav]
