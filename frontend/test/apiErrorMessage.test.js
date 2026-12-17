import test from 'node:test';
import assert from 'node:assert/strict';
import { getApiErrorMessage } from '../src/services/apiErrorMessage.js';

test('prefers the backend error message', () => {
  assert.equal(
    getApiErrorMessage({ response: { data: { message: 'Configuration is missing' } } }, 'Fallback'),
    'Configuration is missing'
  );
});

test('explains network failures without hiding backend responses', () => {
  assert.match(
    getApiErrorMessage({ request: {} }, 'Fallback'),
    /API could not be reached.*CORS configuration/
  );
});

test('uses the screen fallback when no request or response exists', () => {
  assert.equal(getApiErrorMessage(new Error('Invalid request'), 'Fallback'), 'Fallback');
});
