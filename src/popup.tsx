import { useEffect, useState } from "react"

import "~style.css"

interface VideoInfo {
  index: number
  frameId: number
  width: number
  height: number
  duration: number
  currentTime: number
  paused: boolean
  src: string
}

const formatTime = (seconds: number) => {
  if (!seconds || !isFinite(seconds)) return "--:--"
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, "0")}`
}

const extractLabel = (src: string) => {
  if (!src) return ""
  try {
    return new URL(src).hostname
  } catch {
    return src.slice(0, 30)
  }
}

function IndexPopup() {
  const [videos, setVideos] = useState<VideoInfo[]>([])
  const [pipActive, setPipActive] = useState(false)
  const [status, setStatus] = useState("")
  const [loading, setLoading] = useState(true)

  const getActiveTab = async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    })
    return tab?.id
  }

  const scanVideos = async () => {
    setLoading(true)
    setStatus("")
    setVideos([])
    setPipActive(false)

    try {
      const tabId = await getActiveTab()
      if (!tabId) {
        setStatus("タブが見つかりません")
        setLoading(false)
        return
      }

      const results = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () => {
          const videos = document.querySelectorAll("video")
          return {
            hasPiP: !!document.pictureInPictureElement,
            videos: Array.from(videos).map((v, i) => ({
              index: i,
              width: v.videoWidth,
              height: v.videoHeight,
              duration: v.duration,
              currentTime: v.currentTime,
              paused: v.paused,
              src: v.currentSrc || v.src || ""
            }))
          }
        }
      })

      const allVideos: VideoInfo[] = []
      let hasPiP = false
      for (const result of results) {
        if (result.result) {
          if (result.result.hasPiP) hasPiP = true
          for (const v of result.result.videos) {
            allVideos.push({ ...v, frameId: result.frameId })
          }
        }
      }

      setPipActive(hasPiP)
      setVideos(allVideos)
    } catch (e) {
      setStatus(`エラー: ${(e as Error).message}`)
    }
    setLoading(false)
  }

  const activatePiP = async (video: VideoInfo) => {
    try {
      const tabId = await getActiveTab()
      if (!tabId) return

      await chrome.scripting.executeScript({
        target: { tabId, frameIds: [video.frameId] },
        func: (videoIndex: number) => {
          const v = document.querySelectorAll("video")[videoIndex]
          if (v) {
            v.disablePictureInPicture = false
            v.requestPictureInPicture()
          }
        },
        args: [video.index]
      })

      setPipActive(true)
      setStatus("PiP有効化")
    } catch (e) {
      setStatus(`エラー: ${(e as Error).message}`)
    }
  }

  const exitPiP = async () => {
    try {
      const tabId = await getActiveTab()
      if (!tabId) return

      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () => {
          if (document.pictureInPictureElement) {
            document.exitPictureInPicture()
          }
        }
      })

      setPipActive(false)
      setStatus("PiPを解除しました")
    } catch (e) {
      setStatus(`エラー: ${(e as Error).message}`)
    }
  }

  useEffect(() => {
    scanVideos()
  }, [])

  return (
    <div className="plasmo-flex plasmo-flex-col plasmo-items-center plasmo-p-4 plasmo-w-72 plasmo-gap-3">
      <div className="plasmo-flex plasmo-items-center plasmo-justify-between plasmo-w-full">
        <h1 className="plasmo-text-base plasmo-font-bold plasmo-text-slate-800">
          Force PiP
        </h1>
        <button
          onClick={scanVideos}
          type="button"
          className="plasmo-text-xs plasmo-text-slate-400 hover:plasmo-text-slate-600 plasmo-cursor-pointer plasmo-border-none plasmo-bg-transparent plasmo-underline">
          再スキャン
        </button>
      </div>

      {pipActive && (
        <button
          onClick={exitPiP}
          type="button"
          className="plasmo-w-full plasmo-px-4 plasmo-py-2 plasmo-text-sm plasmo-font-medium plasmo-rounded-lg plasmo-transition-all plasmo-border-none plasmo-shadow-lg hover:plasmo-shadow-md active:plasmo-scale-95 plasmo-bg-red-500 hover:plasmo-bg-red-600 plasmo-text-white plasmo-cursor-pointer">
          PiPを解除
        </button>
      )}

      {loading && (
        <p className="plasmo-text-xs plasmo-text-slate-400">検索中...</p>
      )}

      {!loading && videos.length > 0 && (
        <div className="plasmo-w-full plasmo-flex plasmo-flex-col plasmo-gap-2">
          {videos.map((video, i) => (
            <button
              key={`${video.frameId}-${video.index}`}
              onClick={() => activatePiP(video)}
              type="button"
              className="plasmo-w-full plasmo-p-3 plasmo-text-left plasmo-rounded-lg plasmo-border plasmo-border-slate-200 plasmo-bg-white hover:plasmo-bg-blue-50 plasmo-cursor-pointer plasmo-transition-all hover:plasmo-border-blue-300">
              <div className="plasmo-flex plasmo-items-center plasmo-justify-between">
                <span className="plasmo-text-sm plasmo-font-medium plasmo-text-slate-700">
                  動画 {i + 1}
                </span>
                <span
                  className={`plasmo-text-xs plasmo-px-2 plasmo-py-0.5 plasmo-rounded-full ${
                    video.paused
                      ? "plasmo-bg-slate-100 plasmo-text-slate-500"
                      : "plasmo-bg-green-100 plasmo-text-green-700"
                  }`}>
                  {video.paused ? "停止中" : "再生中"}
                </span>
              </div>
              <div className="plasmo-text-xs plasmo-text-slate-400 plasmo-mt-1">
                {video.width}x{video.height} ·{" "}
                {formatTime(video.currentTime)} /{" "}
                {formatTime(video.duration)}
              </div>
              {video.src && (
                <div className="plasmo-text-xs plasmo-text-slate-300 plasmo-mt-0.5 plasmo-truncate">
                  {extractLabel(video.src)}
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      {!loading && videos.length === 0 && !status && (
        <p className="plasmo-text-xs plasmo-text-slate-400">
          動画が見つかりません
        </p>
      )}

      {status && (
        <p className="plasmo-text-xs plasmo-text-slate-500 plasmo-text-center">
          {status}
        </p>
      )}
    </div>
  )
}

export default IndexPopup
