// Deterministic synthetic family tree for local emulators and performance checks.
// Pure: no Firebase imports, so it can be unit-tested.

const FIRST_NAMES = {
  female: ['Naledi', 'Thandiwe', 'Lerato', 'Mmaseiso', 'Zanele', 'Ayanda', 'Palesa', 'Nomsa', 'Refilwe', 'Kgomotso', 'Lindiwe', 'Dineo', 'Busisiwe', 'Mpho', 'Karabo', 'Anna', 'Grace', 'Ruth', 'Esther', 'Sarah'],
  male: ['Thabo', 'Sipho', 'Kagiso', 'Tumelo', 'Mandla', 'Bongani', 'Lesego', 'Katlego', 'Tshepo', 'Sello', 'Neo', 'Themba', 'Lwazi', 'Kabelo', 'David', 'Samuel', 'Peter', 'John', 'Joseph', 'Daniel'],
};
const SURNAMES = ['Mfubha', 'Dingaan', 'Mokoena', 'Nkosi', 'Dlamini', 'Molefe', 'Khumalo', 'Mahlangu', 'Ndlovu', 'Sithole', 'Baloyi', 'Maluleke'];
const PLACES = ['Soweto', 'Polokwane', 'Mthatha', 'Durban', 'Bloemfontein', 'Mahikeng', 'Nelspruit', 'Kimberley', 'Gqeberha', 'Cape Town'];

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pad(value) {
  return String(value).padStart(2, '0');
}

/**
 * Builds people and relationships for one tree.
 * @param {{ treeId: string, ownerId: string, targetSize?: number, seed?: number, today?: Date }} options
 */
function buildSyntheticFamily({ treeId, ownerId, targetSize = 300, seed = 7, today = new Date('2026-12-14T00:00:00Z') }) {
  const random = createRandom(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const people = [];
  const relationships = [];
  const stamp = '2026-01-01T00:00:00.000Z';
  let counter = 0;

  const makePerson = ({ gender, lastName, birthYear, maidenName = '' }) => {
    counter += 1;
    const id = `seed-person-${String(counter).padStart(4, '0')}`;
    // Every fifth person has a birthday within the next 60 days so "Days that matter" has data.
    const soon = counter % 5 === 0;
    const month = soon ? ((today.getUTCMonth() + 1 + (counter % 2)) % 12) + 1 : 1 + Math.floor(random() * 12);
    const day = 1 + Math.floor(random() * 28);
    const exactDate = random() < 0.7 || soon;
    const deceased = birthYear < 1930 || (birthYear < 1965 && random() < 0.3);
    const person = {
      id,
      treeId,
      treeMembershipIds: [treeId],
      treeMemberships: [],
      ownerId,
      firstName: pick(FIRST_NAMES[gender]),
      middleNames: random() < 0.25 ? pick(FIRST_NAMES[gender]) : '',
      lastName,
      maidenName,
      birthSurnameStatus: maidenName ? 'different' : 'same',
      nicknames: random() < 0.15 ? [pick(['Ouma', 'Oupa', 'Sisi', 'Bhuti', 'Mama', 'Papa'])] : [],
      birthPlace: pick(PLACES),
      hometown: pick(PLACES),
      birthDate: exactDate ? `${birthYear}-${pad(month)}-${pad(day)}` : String(birthYear),
      deathDate: deceased ? String(Math.min(today.getUTCFullYear() - 1, birthYear + 60 + Math.floor(random() * 30))) : '',
      lifeStatus: deceased ? 'deceased' : 'living',
      gender,
      notes: random() < 0.2 ? 'Remembered for Sunday lunches and long stories.' : '',
      lifeEvents: [],
      photos: [],
      preferredPhotoId: '',
      createdAt: stamp,
      updatedAt: stamp,
    };
    people.push(person);
    return person;
  };

  const link = (type, fromPersonId, toPersonId) => {
    const id = type === 'spouse'
      ? `spouse_${[fromPersonId, toPersonId].sort().join('_')}`
      : `parent_${fromPersonId}_${toPersonId}`;
    relationships.push({
      id, treeId, ownerId, type, fromPersonId, toPersonId,
      ...(type === 'spouse' ? { relationshipStatus: 'married' } : { parentChildKind: 'biological' }),
      createdAt: stamp,
    });
  };

  const founderSurname = SURNAMES[0];
  const founder = makePerson({ gender: 'male', lastName: founderSurname, birthYear: 1840 });
  const founderSpouse = makePerson({ gender: 'female', lastName: founderSurname, maidenName: pick(SURNAMES.slice(1)), birthYear: 1843 });
  link('spouse', founder.id, founderSpouse.id);

  let couples = [[founder, founderSpouse]];
  let generation = 1;
  while (people.length < targetSize && couples.length) {
    const nextCouples = [];
    for (const [father, mother] of couples) {
      const childCount = 2 + Math.floor(random() * 3);
      for (let index = 0; index < childCount && people.length < targetSize; index += 1) {
        const gender = random() < 0.5 ? 'female' : 'male';
        const birthYear = 1840 + generation * 24 + Math.floor(random() * 8);
        if (birthYear > today.getUTCFullYear() - 1) continue;
        const child = makePerson({ gender, lastName: father.lastName, birthYear });
        link('parent-child', father.id, child.id);
        link('parent-child', mother.id, child.id);
        if (people.length < targetSize && birthYear < today.getUTCFullYear() - 22 && random() < 0.8) {
          const spouseGender = gender === 'female' ? 'male' : 'female';
          const spouseSurname = pick(SURNAMES.slice(1));
          const spouse = spouseGender === 'female'
            ? makePerson({ gender: 'female', lastName: child.lastName, maidenName: spouseSurname, birthYear: birthYear + 1 })
            : makePerson({ gender: 'male', lastName: spouseSurname, birthYear: birthYear - 1 });
          if (gender === 'female') child.lastName = spouse.lastName;
          link('spouse', child.id, spouse.id);
          nextCouples.push(gender === 'male' ? [child, spouse] : [spouse, child]);
        }
      }
    }
    couples = nextCouples;
    generation += 1;
  }

  return { people, relationships };
}

module.exports = { buildSyntheticFamily, createRandom };
