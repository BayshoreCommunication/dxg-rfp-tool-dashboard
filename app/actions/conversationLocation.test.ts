/** @jest-environment node */
jest.mock('@/lib/server/backendClient', () => ({ authenticatedBackendFetch: jest.fn() }));
import { authenticatedBackendFetch } from '@/lib/server/backendClient';
import { getConversationAction, patchConversationQuestionAction, searchUsCitiesAction } from './conversation';

const backend = jest.mocked(authenticatedBackendFetch);

const question = (overrides: Record<string, unknown> = {}) => ({
  id: 'q-location',
  code: 'VENUE_LOCATION',
  severity: 'question',
  paths: ['/content/venueSchedule/venueCity', '/content/venueSchedule/venueState'],
  prompt: 'Where will the event be held? Choose the city and state.',
  status: 'open',
  answerType: 'us_location',
  options: [],
  suggestedAnswer: 'Portland, OR',
  answeredMessageId: null,
  contextRunId: null,
  createdAt: '',
  ...overrides,
});

beforeEach(() => backend.mockReset());

test('accepts the us_location answer type with both venue paths', async () => {
  backend.mockResolvedValue(Response.json({ data: { conversation: null, messages: [], questions: [question()] } }));
  const result = await getConversationAction('p1');
  expect(result.success).toBe(true);
  if (!result.success) return;
  expect(result.data.questions[0]).toMatchObject({
    answerType: 'us_location',
    paths: ['/content/venueSchedule/venueCity', '/content/venueSchedule/venueState'],
    suggestedAnswer: 'Portland, OR',
  });
});

test('still falls back to text for an unknown answer type', async () => {
  backend.mockResolvedValue(Response.json({ data: { conversation: null, messages: [], questions: [question({ answerType: 'geo_point' })] } }));
  const result = await getConversationAction('p1');
  expect(result.success && result.data.questions[0].answerType).toBe('text');
});

test('submits the location answer as a { city, state } object', async () => {
  backend.mockResolvedValue(Response.json({ data: { id: 'q-location', status: 'answered', answeredMessageId: 'm1' } }));
  const result = await patchConversationQuestionAction('p1', 'q-location', {
    status: 'answered',
    answer: { city: 'Portland', state: 'ME' },
  });
  expect(result.success).toBe(true);
  const [, init] = backend.mock.calls[0];
  expect(JSON.parse(String(init?.body))).toEqual({ status: 'answered', answer: { city: 'Portland', state: 'ME' } });
});

test('passes the backend title through for an invalid location', async () => {
  backend.mockResolvedValue(Response.json(
    { code: 'INVALID_QUESTION_ANSWER', title: 'Portland is not a city in Texas. Choose another state.' },
    { status: 422 },
  ));
  const result = await patchConversationQuestionAction('p1', 'q-location', {
    status: 'answered',
    answer: { city: 'Portland', state: 'TX' },
  });
  expect(result).toMatchObject({ success: false, message: 'Portland is not a city in Texas. Choose another state.' });
});

describe('searchUsCitiesAction', () => {
  test('calls the city endpoint and keeps only well-formed rows', async () => {
    backend.mockResolvedValue(Response.json({
      data: {
        suggestions: [
          { city: 'Portland', state: 'OR', stateName: 'Oregon' },
          { city: 'Portland', state: 'Maine' },
          { city: '', state: 'ME' },
        ],
        states: ['OR', 'ME', 'ME', 'xx', 3],
      },
    }));
    const result = await searchUsCitiesAction('Portland', 50);
    const [url] = backend.mock.calls[0];
    expect(String(url)).toContain('/api/v1/locations/us-cities?q=Portland&limit=20');
    expect(result).toMatchObject({
      success: true,
      data: { suggestions: [{ city: 'Portland', state: 'OR', stateName: 'Oregon' }], states: ['OR', 'ME'] },
    });
  });

  test('skips the backend for a query under two characters', async () => {
    const result = await searchUsCitiesAction(' P ');
    expect(backend).not.toHaveBeenCalled();
    expect(result).toMatchObject({ success: true, data: { suggestions: [], states: [] } });
  });
});
