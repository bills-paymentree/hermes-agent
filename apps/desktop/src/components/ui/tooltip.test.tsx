import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $tipsEnabled } from '@/store/tips'

import { OverflowTip, suppressNonKeyboardFocusOpen, Tip } from './tooltip'

// Radix opens tooltips on ANY trigger focus; menus/dialogs restore focus to
// their trigger on close, which left tips stuck open after a mouse pick (e.g.
// the composer model pill). The trigger's focus handler must preventDefault —
// which Radix's composed handler honors — for non-keyboard focus only.
//
// The regression these guard: `:focus-visible` on its own says "true" for a
// mouse pick out of a Radix menu, because the menu's autofocus/arrow-key
// navigation puts Chromium in keyboard modality before focus returns to the
// trigger. Only the last real input device separates the two cases.

const focusEvent = (matchesImpl: (selector: string) => boolean) => {
  const preventDefault = vi.fn()

  return {
    event: {
      currentTarget: { matches: matchesImpl } as unknown as HTMLElement,
      preventDefault
    } as unknown as React.FocusEvent<HTMLElement>,
    preventDefault
  }
}

const focusVisible = (selector: string) => selector === ':focus-visible'
const notFocusVisible = (selector: string) => selector !== ':focus-visible'

describe('suppressNonKeyboardFocusOpen', () => {
  it('suppresses the focus-open when a mouse pick restores focus to the trigger', () => {
    // The menu leaves Chromium in keyboard modality, so :focus-visible matches
    // even though the user clicked — this is the model-pill bug.
    const { event, preventDefault } = focusEvent(focusVisible)

    suppressNonKeyboardFocusOpen(event, 'pointer')

    expect(preventDefault).toHaveBeenCalledOnce()
  })

  it('keeps the focus-open for keyboard (Tab) focus — a11y path', () => {
    const { event, preventDefault } = focusEvent(focusVisible)

    suppressNonKeyboardFocusOpen(event, 'keyboard')

    expect(preventDefault).not.toHaveBeenCalled()
  })

  it('still suppresses a programmatic focus that is not focus-visible in keyboard modality', () => {
    const { event, preventDefault } = focusEvent(notFocusVisible)

    suppressNonKeyboardFocusOpen(event, 'keyboard')

    expect(preventDefault).toHaveBeenCalledOnce()
  })

  it('falls back to the modality when :focus-visible is unsupported', () => {
    const unsupported = () => {
      throw new Error('unsupported selector')
    }

    const keyboard = focusEvent(unsupported)

    suppressNonKeyboardFocusOpen(keyboard.event, 'keyboard')

    expect(keyboard.preventDefault).not.toHaveBeenCalled()

    const pointer = focusEvent(unsupported)

    suppressNonKeyboardFocusOpen(pointer.event, 'pointer')

    expect(pointer.preventDefault).toHaveBeenCalledOnce()
  })
})

describe('the tips switch also gates hover label bubbles', () => {
  // Bill, 2026-12-17: the pointer-hover pop-up is the same noise class as a
  // rotating tip, so "Tips & guided tours" off must silence both. The default
  // stays on: nothing changes for anyone who never touches the switch.
  afterEach(() => {
    cleanup()
    $tipsEnabled.set(true)
  })

  it('opens hover label bubbles by default', () => {
    const { container } = render(
      <Tip label="Send">
        <button>go</button>
      </Tip>
    )

    expect(container.querySelector('[data-slot="tooltip-trigger"]')).not.toBeNull()
  })

  it('renders the child untouched when tips are off', () => {
    $tipsEnabled.set(false)
    const { container, getByText } = render(
      <Tip label="Send">
        <button>go</button>
      </Tip>
    )

    expect(getByText('go')).toBeTruthy()
    expect(container.querySelector('[data-slot="tooltip-trigger"]')).toBeNull()
  })

  it('renders an overflow tip child untouched when tips are off', () => {
    $tipsEnabled.set(false)
    const { container, getByText } = render(
      <OverflowTip label="A long row title">
        <button>A long row title</button>
      </OverflowTip>
    )

    expect(getByText('A long row title')).toBeTruthy()
    expect(container.querySelector('[data-slot="tooltip-trigger"]')).toBeNull()
  })
})
