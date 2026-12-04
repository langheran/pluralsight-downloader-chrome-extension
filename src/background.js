// downloadId -> { sendResponse, timer } for pending 'download-sync' requests
const pendingSyncResponses = new Map()

// Safety net: never leave the content script waiting forever if the download
// never reports completion (e.g. the service worker was restarted).
const SYNC_RESPONSE_TIMEOUT = 5 * 60 * 1000

const resolveSync = (downloadId, payload) => {
	const entry = pendingSyncResponses.get(downloadId)
	if (!entry) return
	pendingSyncResponses.delete(downloadId)
	clearTimeout(entry.timer)
	try {
		entry.sendResponse(payload)
	} catch (e) {
		// The message port may already be closed; nothing to do.
	}
}

chrome.downloads.onChanged.addListener(function (delta) {
	if (!delta.state || delta.state.current !== 'complete') return
	resolveSync(delta.id, { actionStatus: 'File downloaded successfully' })
})

chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
	if (request.action === 'download' || request.action === 'download-sync') {
		const targetPath = request.filePath

		// The target path is passed straight to the download call: MV3 service
		// workers can be suspended between events, so relying on a module-level
		// variable plus onDeterminingFilename is not reliable.
		chrome.downloads.download(
			{
				url: request.link,
				filename: targetPath.replace(/\\/g, '/'),
			},
			function (downloadId) {
				if (chrome.runtime.lastError || downloadId === undefined) {
					sendResponse({ actionStatus: `Failed to download ${targetPath}` })
					return
				}

				if (request.action === 'download-sync') {
					const timer = setTimeout(
						() => resolveSync(downloadId, { actionStatus: 'Download still in progress' }),
						SYNC_RESPONSE_TIMEOUT,
					)
					pendingSyncResponses.set(downloadId, { sendResponse, timer })
				} else {
					sendResponse({ actionStatus: `${targetPath} DOWNLOADED!!!` })
				}
			},
		)

		// Keep the message channel open for the asynchronous response.
		return true
	} else if (request.action === 'download-text') {
		const targetPath = request.filePath.replace(/\\/g, '/')
		const url = `data:audio/x-mpegurl;charset=utf-8,${encodeURIComponent(request.text)}`

		chrome.downloads.download({ url: url, filename: targetPath }, function (downloadId) {
			if (chrome.runtime.lastError || downloadId === undefined) {
				sendResponse({ actionStatus: `Failed to download ${targetPath}` })
				return
			}
			sendResponse({ actionStatus: `${targetPath} DOWNLOADED!!!` })
		})

		return true
	} else if (request.action === 'badge') {
		chrome.action.setBadgeBackgroundColor({
			color: [122, 186, 122, 255],
		})
		chrome.action.setBadgeText({ text: `${request.text}` })
	}
})

chrome.runtime.onInstalled.addListener(function () {
	chrome.storage.sync.set({ Status: 'Ready' }, undefined)
	chrome.storage.sync.set({ CourseTitle: '' }, undefined)
	chrome.storage.sync.set({ speedPercent: '80' }, undefined)
	chrome.storage.sync.set({ Completion_Module: [0, 0] }, undefined)
	chrome.storage.sync.set({ Completion_Video: [0, 0] }, undefined)
	chrome.storage.sync.set({ maxDuration: '0' }, undefined)
	chrome.storage.sync.set({ btnStop: false }, undefined)
	chrome.storage.sync.set({ btnSkip: false }, undefined)
	chrome.storage.sync.set({ btnDwnAll: false }, undefined)
	chrome.storage.sync.set({ btnDwnCur: false }, undefined)
	chrome.storage.sync.set({ AddedCourseCount: '0' }, undefined)
})
