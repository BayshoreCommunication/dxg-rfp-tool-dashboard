import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import ForgotPasswordPage from './ForgotPasswordPage'

jest.mock('next/image', () => ({ __esModule: true, default: () => null }))
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }))

const mockSendOtp = jest.fn()
jest.mock('@/app/actions/auth', () => ({
  sendForgotPasswordOtpAction: (...a: unknown[]) => mockSendOtp(...a),
  verifyForgotPasswordOtpAction: jest.fn(),
  resetPasswordAction: jest.fn(),
}))

beforeEach(() => jest.clearAllMocks())

const submit = (value: string) => {
  fireEvent.change(screen.getByLabelText('Email Address'), { target: { value } })
  fireEvent.submit(screen.getByLabelText('Email Address').closest('form')!)
}

describe('ForgotPasswordPage', () => {
  it('tells an empty email apart from a malformed one, before asking the server', () => {
    render(<ForgotPasswordPage />)
    submit('')
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter your email.')
    submit('not-an-email')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.')
    expect(mockSendOtp).not.toHaveBeenCalled()
  })

  it('sends the code to the trimmed address', async () => {
    mockSendOtp.mockResolvedValue({ success: true, message: 'Code sent.' })
    render(<ForgotPasswordPage />)
    submit('  Pat@Acme.test ')
    await waitFor(() => expect(mockSendOtp).toHaveBeenCalledWith('pat@acme.test'))
  })
})
