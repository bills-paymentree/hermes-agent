// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '@/i18n'

import { useVoiceRecorder } from './use-voice-recorder'

const mic = vi.hoisted(() => ({
  handle: {
    cancel: vi.fn(),
    start: vi.fn(),
    stop: vi.fn()
  },
  setRecording: null as null | ((value: boolean) => void)
}))

vi.mock('./use-mic-recorder', async () => {
  const React = await import('react')

  return {
    useMicRecorder: () => {
      const [recording, setRecording] = React.useState(false)

      mic.setRecording = setRecording

      return {
        handle: mic.handle,
        levelStore: { get: () => 0, listen: () => () => {}, subscribe: () => () => {} },
        recording
      }
    }
  }
})

vi.mock('../scope', () => ({
  useComposerScope: () => ({ connectionId: null, profile: null, target: 'main' })
}))

vi.mock('@/hermes', () => ({
  resolveOwnerNow: () => ({ connectionId: null, profile: 'default' })
}))

vi.mock('@/lib/stt-lease', () => ({
  VOICE_INPUT_LEASE: 'voice',
  syncSttLease: vi.fn().mockResolvedValue(true)
}))

vi.mock('@/lib/voice-client-direct', () => ({ fetchVoiceClientConfigFor: vi.fn().mockResolvedValue(null) }))

function wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider configClient={null} initialLocale="en">
      {children}
    </I18nProvider>
  )
}

function mount() {
  return renderHook(
    () =>
      useVoiceRecorder({
        focusInput: vi.fn(),
        onTranscribeAudio: vi.fn().mockResolvedValue(''),
        onTranscript: vi.fn(),
        onTranscriptAndSend: undefined
      }),
    { wrapper }
  )
}

beforeEach(() => {
  mic.setRecording = null
  mic.handle.cancel.mockReset()
  mic.handle.start.mockReset().mockImplementation(async () => {
    mic.setRecording?.(true)
  })
  mic.handle.stop.mockReset().mockImplementation(async () => {
    mic.setRecording?.(false)

    return null
  })
})

afterEach(cleanup)

describe('a status may never outlive its take', () => {
  it('reconciles the stuck recording status when the capture dies under the take', async () => {
    const view = mount()

    act(() => view.result.current.dictate())
    await waitFor(() => expect(view.result.current.voiceStatus).toBe('recording'))

    // The capture ends (recorder flag false) while the take's release path was
    // skipped: the green button and the stuck status are the same bug. The
    // status must reconcile back to idle so dictate()/stopAndSend work again.
    act(() => {
      mic.setRecording?.(false)
    })

    await waitFor(() => expect(view.result.current.voiceStatus).toBe('idle'))
  })
})