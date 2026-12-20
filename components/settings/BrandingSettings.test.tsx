import { fireEvent, render, screen } from '@testing-library/react'
import BrandingSettings from './BrandingSettings'
import type { BrandingSettingsForm } from './SettingsDetials'

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({
    src,
    alt,
    unoptimized,
    onError,
  }: {
    src: string
    alt: string
    unoptimized?: boolean
    onError?: () => void
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      data-unoptimized={String(Boolean(unoptimized))}
      onError={onError}
    />
  ),
}))

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const mockOnChange = jest.fn()
const defaultValue: BrandingSettingsForm = {
  brandName: 'Acme Corp',
  linkPrefix: 'acme',
  defaultFont: 'Poppins',
  signatureColor: '#2FC6F5',
  logoFile: null,
}

beforeEach(() => jest.clearAllMocks())

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('BrandingSettings — rendering', () => {
  it('renders the Branding heading', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    expect(screen.getByText('Branding')).toBeInTheDocument()
  })

  it('renders brand name input with current value', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    expect(screen.getByDisplayValue('Acme Corp')).toBeInTheDocument()
  })

  // The prefix changed no real link (vendors get ${FRONTEND_URL}/proposal-view/<slug> from the
  // backend). Its one effect was as a fallback brand name on the proposal document, which is
  // removed too. The field is gone; the stored value stays in the form state untouched.
  it('does not offer a proposal link prefix or name another product domain', () => {
    const { container } = render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    expect(screen.queryByLabelText(/link prefix/i)).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue('acme')).not.toBeInTheDocument()
    expect(container.textContent).not.toMatch(/goprospero/i)
  })

  it('renders font dropdown with Poppins/Inter/Roboto options', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    const select = screen.getByRole('combobox')
    expect(select).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Poppins' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Inter' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Roboto' })).toBeInTheDocument()
  })

  it('renders signature color input with current value', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    expect(screen.getByDisplayValue('#2FC6F5')).toBeInTheDocument()
  })

  it('renders the logo drop zone with its format and size hint', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    const zone = screen.getByRole('button', { name: /drag and drop your logo, or browse/i })
    expect(zone).toHaveAccessibleDescription('PNG, JPG, SVG or WebP · up to 4 MB')
    expect(screen.queryByRole('button', { name: 'Remove logo' })).not.toBeInTheDocument()
  })
})

const logoInput = (container: HTMLElement) =>
  container.querySelector('input[type="file"]') as HTMLInputElement

const fileOfSize = (name: string, type: string, bytes: number) => {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: bytes })
  return file
}

describe('BrandingSettings — company logo', () => {
  const createObjectURL = jest.fn(() => 'blob:http://localhost/preview-1')
  const revokeObjectURL = jest.fn()

  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL })
  })

  it('shows a saved logo as a row with Replace and Remove', () => {
    render(
      <BrandingSettings
        value={{ ...defaultValue, logoFile: 'https://example.com/logo.png' }}
        onChange={mockOnChange}
      />,
    )
    expect(screen.getByAltText('Company logo preview')).toBeInTheDocument()
    expect(screen.getByText('Current logo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Replace' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove logo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /drag and drop/i })).not.toBeInTheDocument()
  })

  it('loads persisted logos directly without the Next.js image optimizer', () => {
    render(
      <BrandingSettings
        value={{ ...defaultValue, logoFile: 'https://assets.example.com/logo.svg' }}
        onChange={mockOnChange}
      />,
    )

    expect(screen.getByAltText('Company logo preview')).toHaveAttribute(
      'data-unoptimized',
      'true',
    )
  })

  it('replaces a failed logo preview with the drop zone', () => {
    render(
      <BrandingSettings
        value={{ ...defaultValue, logoFile: 'https://assets.example.com/missing.png' }}
        onChange={mockOnChange}
      />,
    )

    fireEvent.error(screen.getByAltText('Company logo preview'))

    expect(screen.queryByAltText('Company logo preview')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /drag and drop your logo/i })).toBeInTheDocument()
  })

  it('accepts a chosen image: previews it and hands the file to the parent', () => {
    const onLogoFileSelected = jest.fn()
    const { container, rerender } = render(
      <BrandingSettings
        value={defaultValue}
        onChange={mockOnChange}
        onLogoFileSelected={onLogoFileSelected}
      />,
    )
    const file = fileOfSize('acme-logo.png', 'image/png', 48 * 1024)
    fireEvent.change(logoInput(container), { target: { files: [file] } })

    expect(mockOnChange).toHaveBeenCalledWith(
      expect.objectContaining({ logoFile: 'blob:http://localhost/preview-1' }),
    )
    expect(onLogoFileSelected).toHaveBeenCalledWith(file)

    rerender(
      <BrandingSettings
        value={{ ...defaultValue, logoFile: 'blob:http://localhost/preview-1' }}
        onChange={mockOnChange}
        onLogoFileSelected={onLogoFileSelected}
      />,
    )
    expect(screen.getByText('acme-logo.png')).toBeInTheDocument()
    expect(screen.getByText('48 KB · Saved when you update settings')).toBeInTheDocument()
  })

  it('accepts a file dropped on the zone', () => {
    const onLogoFileSelected = jest.fn()
    render(
      <BrandingSettings
        value={defaultValue}
        onChange={mockOnChange}
        onLogoFileSelected={onLogoFileSelected}
      />,
    )
    const zone = screen.getByRole('button', { name: /drag and drop your logo/i })
    const file = fileOfSize('acme.svg', 'image/svg+xml', 2048)
    const dataTransfer = { types: ['Files'], files: [file] }

    fireEvent.dragEnter(zone, { dataTransfer })
    expect(screen.getByText('Drop your logo to upload')).toBeInTheDocument()
    fireEvent.drop(zone, { dataTransfer })

    expect(onLogoFileSelected).toHaveBeenCalledWith(file)
    expect(screen.queryByText('Drop your logo to upload')).not.toBeInTheDocument()
  })

  it('ignores a drag that carries no file', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    const zone = screen.getByRole('button', { name: /drag and drop your logo/i })
    fireEvent.dragEnter(zone, { dataTransfer: { types: ['text/plain'], files: [] } })
    expect(screen.queryByText('Drop your logo to upload')).not.toBeInTheDocument()
  })

  it.each([
    ['a PDF', fileOfSize('brand.pdf', 'application/pdf', 1024), /file type isn't supported/i],
    ['a typeless file with a wrong extension', fileOfSize('logo.heic', '', 1024), /file type isn't supported/i],
    ['an empty file', fileOfSize('logo.png', 'image/png', 0), /that file is empty/i],
    ['a file over 4 MB', fileOfSize('huge.png', 'image/png', 4 * 1024 * 1024 + 1), /that file is too large\. Logos can be up to 4 MB\./i],
  ])('rejects %s with an inline error and keeps the form unchanged', (_label, file, message) => {
    const onLogoFileSelected = jest.fn()
    const { container } = render(
      <BrandingSettings
        value={defaultValue}
        onChange={mockOnChange}
        onLogoFileSelected={onLogoFileSelected}
      />,
    )
    fireEvent.change(logoInput(container), { target: { files: [file] } })

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(mockOnChange).not.toHaveBeenCalled()
    expect(onLogoFileSelected).not.toHaveBeenCalled()
  })

  it('accepts a file of exactly 4 MB and one with no reported type but an image extension', () => {
    const onLogoFileSelected = jest.fn()
    const { container } = render(
      <BrandingSettings
        value={defaultValue}
        onChange={mockOnChange}
        onLogoFileSelected={onLogoFileSelected}
      />,
    )
    fireEvent.change(logoInput(container), {
      target: { files: [fileOfSize('edge.png', 'image/png', 4 * 1024 * 1024)] },
    })
    fireEvent.change(logoInput(container), {
      target: { files: [fileOfSize('Dragged Logo.SVG', '', 900)] },
    })
    expect(onLogoFileSelected).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('clears an earlier error once a valid file is chosen', () => {
    const { container } = render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    fireEvent.change(logoInput(container), {
      target: { files: [fileOfSize('brand.pdf', 'application/pdf', 1024)] },
    })
    expect(screen.getByRole('alert')).toBeInTheDocument()
    fireEvent.change(logoInput(container), {
      target: { files: [fileOfSize('logo.png', 'image/png', 1024)] },
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the current logo when a replacement is rejected', () => {
    const { container } = render(
      <BrandingSettings
        value={{ ...defaultValue, logoFile: 'https://example.com/logo.png' }}
        onChange={mockOnChange}
      />,
    )
    fireEvent.change(logoInput(container), {
      target: { files: [fileOfSize('brand.pdf', 'application/pdf', 1024)] },
    })
    expect(screen.getByAltText('Company logo preview')).toBeInTheDocument()
    expect(mockOnChange).not.toHaveBeenCalled()
  })

  it('removes the logo: clears the form value and the pending file', () => {
    const onLogoFileSelected = jest.fn()
    render(
      <BrandingSettings
        value={{ ...defaultValue, logoFile: 'https://example.com/logo.png' }}
        onChange={mockOnChange}
        onLogoFileSelected={onLogoFileSelected}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remove logo' }))

    expect(mockOnChange).toHaveBeenCalledWith(expect.objectContaining({ logoFile: null }))
    expect(onLogoFileSelected).toHaveBeenCalledWith(null)
  })
})

describe('BrandingSettings — onChange callbacks', () => {
  it('calls onChange when brand name changes', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    fireEvent.change(screen.getByDisplayValue('Acme Corp'), { target: { value: 'New Brand' } })
    expect(mockOnChange).toHaveBeenCalledWith(
      expect.objectContaining({ brandName: 'New Brand' }),
    )
  })

  it('keeps the stored link prefix when another field changes', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    fireEvent.change(screen.getByDisplayValue('Acme Corp'), { target: { value: 'New Brand' } })
    expect(mockOnChange).toHaveBeenCalledWith(
      expect.objectContaining({ brandName: 'New Brand', linkPrefix: 'acme' }),
    )
  })

  it('calls onChange when font is changed', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Inter' } })
    expect(mockOnChange).toHaveBeenCalledWith(
      expect.objectContaining({ defaultFont: 'Inter' }),
    )
  })

  it('calls onChange with valid hex when signature color changes', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    fireEvent.change(screen.getByDisplayValue('#2FC6F5'), { target: { value: '#FF0000' } })
    expect(mockOnChange).toHaveBeenCalledWith(
      expect.objectContaining({ signatureColor: '#FF0000' }),
    )
  })

  it('resets to fallback color when a 7-char invalid hex is entered', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    // 7-char invalid hex → handleHexChange falls back to the default #2FC6F5
    fireEvent.change(screen.getByDisplayValue('#2FC6F5'), { target: { value: '#ZZZZZZ' } })
    expect(mockOnChange).toHaveBeenCalledWith(
      expect.objectContaining({ signatureColor: '#2FC6F5' }),
    )
  })

  it('does not call onChange while the user is mid-typing (< 7 chars)', () => {
    render(<BrandingSettings value={defaultValue} onChange={mockOnChange} />)
    fireEvent.change(screen.getByDisplayValue('#2FC6F5'), { target: { value: '#FF' } })
    expect(mockOnChange).not.toHaveBeenCalled()
  })
})
