import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonRecord } from '../components/dto/person';
import {
  dateYear, eventMarkers, eventsInYear, fadedIdsForYear, fractionForYear, lifeStateInYear, timelineEvents, timelineRange, yearAtFraction,
} from '../components/family-timeline';

const person = (id: string, birthDate: string, deathDate = '', lifeEvents: PersonRecord['lifeEvents'] = []) =>
  ({ id, birthDate, deathDate, lifeEvents, firstName: id, lastName: '' }) as unknown as PersonRecord;

test('years come from full, partial and approximate dates only', () => {
  assert.equal(dateYear('1950-04-12'), 1950);
  assert.equal(dateYear('~1930'), 1930);
  assert.equal(dateYear('1888'), 1888);
  assert.equal(dateYear(''), null);
  assert.equal(dateYear('unknown'), null);
});

test('people fade out before birth and after death; undated people stay', () => {
  const gran = person('gran', '1920', '1990');
  const mum = person('mum', '1950-03-01');
  const nobody = person('nobody', '');
  assert.equal(lifeStateInYear(gran, 1919), 'not-born');
  assert.equal(lifeStateInYear(gran, 1920), 'alive');
  assert.equal(lifeStateInYear(gran, 1990), 'alive');
  assert.equal(lifeStateInYear(gran, 1991), 'passed');
  assert.equal(lifeStateInYear(nobody, 1900), 'unknown');
  assert.deepEqual([...fadedIdsForYear([gran, mum, nobody], 1940)].sort(), ['mum']);
  assert.deepEqual([...fadedIdsForYear([gran, mum, nobody], 2000)].sort(), ['gran']);
});

test('events list births, marriages, moves and deaths in order without doubling a death', () => {
  const gran = person('gran', '1920', '1990', [
    { id: 'e1', type: 'married', title: 'Wedding', date: '1945-06-01', description: '' },
    { id: 'e2', type: 'moved', title: 'To Durban', date: '1960', description: '' },
    { id: 'e3', type: 'death', title: 'Passed', date: '1990', description: '' },
    { id: 'e4', type: 'custom', title: 'Ignored', date: '1970', description: '' },
    { id: 'e5', type: 'married', title: 'Undated', date: '', description: '' },
  ]);
  const events = timelineEvents([gran, person('mum', '1950')]);
  assert.deepEqual(events.map(e => `${e.year}:${e.kind}`), ['1920:birth', '1945:marriage', '1950:birth', '1960:move', '1990:death']);
  assert.deepEqual(eventsInYear(events, 1945).map(e => e.title), ['Wedding']);
});

test('the slider maps between years and positions and groups nearby events', () => {
  const events = timelineEvents([person('a', '1900'), person('b', '1901'), person('c', '2000')]);
  const range = timelineRange(events, 2026)!;
  assert.deepEqual(range, { min: 1900, max: 2026 });
  assert.equal(timelineRange([], 2026), null);
  assert.equal(yearAtFraction(range, 0), 1900);
  assert.equal(yearAtFraction(range, 1), 2026);
  assert.equal(yearAtFraction(range, 2), 2026);
  assert.equal(yearAtFraction(range, fractionForYear(range, 1963)), 1963);
  const markers = eventMarkers(events, range, 10);
  assert.equal(markers.length, 2);
  assert.equal(markers[0].count, 2);
});
