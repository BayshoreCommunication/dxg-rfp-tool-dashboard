import { act, fireEvent, render, screen } from '@testing-library/react'
import { AUTH_CAROUSEL_PROMPT, AuthCarousel } from './AuthCarousel'

const setReducedMotion = (reduce: boolean) => {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })) as unknown as typeof window.matchMedia
}

const currentSlide = () =>
  screen.getAllByRole('article', { hidden: true }).findIndex((slide) => slide.getAttribute('aria-hidden') === 'false')

describe('AuthCarousel', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    setReducedMotion(false)
  })
  afterEach(() => jest.useRealTimers())

  it('shows one slide at a time and moves with the arrows and dots', () => {
    render(<AuthCarousel />)
    expect(currentSlide()).toBe(0)
    expect(screen.getByRole('button', { name: 'Previous slide' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }))
    expect(currentSlide()).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: /Go to slide 4/ }))
    expect(currentSlide()).toBe(3)
    expect(screen.getByRole('button', { name: /Go to slide 4/ })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'Next slide' })).toBeDisabled()
  })

  it('moves on by itself until paused', () => {
    render(<AuthCarousel />)
    act(() => jest.advanceTimersByTime(6000))
    expect(currentSlide()).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Pause slideshow' }))
    act(() => jest.advanceTimersByTime(12000))
    expect(currentSlide()).toBe(1)
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeInTheDocument()
  })

  it('types the prompt on the first slide', () => {
    const { container } = render(<AuthCarousel />)
    act(() => jest.advanceTimersByTime(45 * 12))
    expect(container.textContent).not.toContain(AUTH_CAROUSEL_PROMPT)
    for (let step = 0; step < AUTH_CAROUSEL_PROMPT.length; step += 1) act(() => jest.advanceTimersByTime(45))
    expect(container.textContent).toContain(AUTH_CAROUSEL_PROMPT)
  })

  it('stays still and shows the whole prompt when reduced motion is asked for', () => {
    setReducedMotion(true)
    const { container } = render(<AuthCarousel />)
    expect(container.textContent).toContain(AUTH_CAROUSEL_PROMPT)
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeInTheDocument()
    act(() => jest.advanceTimersByTime(20000))
    expect(currentSlide()).toBe(0)
  })
})
