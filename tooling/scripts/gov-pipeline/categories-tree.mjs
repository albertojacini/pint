/**
 * The Category tree: Pint's policy areas. This file is the tree; a database
 * is made to match it with `pnpm gov-pipeline categories sync` (the seed does
 * the same on the local database). To change the tree, change this file.
 *
 * Each node:
 *   key          its identity, unique in the whole tree. It never changes: a
 *                node keeps its key when it is renamed or moved, so what
 *                points at the Category keeps pointing at it. A node whose
 *                key leaves this file is deleted by the sync, which refuses
 *                while anything still points at it.
 *   title        in English.
 *   description  one line saying what belongs there, for whoever places a
 *                Provision. Optional.
 *   children     in display order.
 *
 * How the tree is cut:
 * - The roots cover everything a government does, at any level. They follow
 *   the divisions of COFOG (the UN Classification of the Functions of
 *   Government), with two departures: Transport, Energy and Labour are roots
 *   of their own and not parts of "economic affairs", because that is how
 *   citizens and governments name them; and titles are plain words.
 * - Every root has its second level. A branch is split further only when
 *   enough Provisions land in it to need it (so far: transport).
 * - A Category says what a thing does, never which level of government does
 *   it: the same tree serves a borough, a city, a region, a country and a
 *   supranational body, and the level is carried by the Entity that owns the
 *   Provision. So no title assumes a level, and no node is limited to one.
 * - A thing is placed by what it is, not by who runs it or what it serves: a
 *   stake in a transport company is a holding, a school bus is transport.
 */


export const categoriesTree = [
  {
    key: 'government-and-administration',
    title: 'Government and Administration',
    description: 'How the government itself works and deals with citizens.',
    children: [
      { key: 'institutions-and-elections', title: 'Institutions and Elections', description: 'Councils, executives, elections, referendums.' },
      { key: 'civic-participation', title: 'Civic Participation', description: 'Participatory budgets, consultations, petitions, neighbourhood bodies.' },
      { key: 'civil-registry', title: 'Civil Registry', description: 'Residence, identity documents, civil status, electoral rolls.' },
      { key: 'digital-services', title: 'Digital Services', description: 'Online services, open data, digital identity.' },
      { key: 'transparency-and-integrity', title: 'Transparency and Integrity', description: 'Access to documents, anti-corruption, audits.' },
      { key: 'public-workforce', title: 'Public Workforce', description: 'Public employees: hiring, pay, organisation.' },
      { key: 'public-procurement', title: 'Public Procurement', description: 'How the government buys works, goods and services.' },
      { key: 'relations-between-governments', title: 'Relations between Governments', description: 'Transfers, delegated functions, bodies shared with other governments.' },
    ],
  },
  {
    key: 'finance',
    title: 'Finance',
    description: 'What the government collects, owns and owes.',
    children: [
      { key: 'taxes-and-fees', title: 'Taxes and Fees', description: 'Taxes, levies and charges, and how they are collected.' },
      { key: 'budget-and-debt', title: 'Budget and Debt', description: 'Budget rules, borrowing, reserves.' },
      { key: 'public-holdings', title: 'Public Holdings', description: 'Stakes in companies and bodies, whatever the company does.' },
      { key: 'public-property', title: 'Public Property', description: 'Buildings and land the government owns, rents out or sells.' },
    ],
  },
  {
    key: 'public-safety-and-justice',
    title: 'Public Safety and Justice',
    children: [
      { key: 'policing', title: 'Policing', description: 'Police forces, local police, video surveillance, public order.' },
      { key: 'fire-and-rescue', title: 'Fire and Rescue', description: 'Fire services and emergency rescue.' },
      { key: 'civil-protection', title: 'Civil Protection', description: 'Preparing for and responding to disasters: floods, earthquakes, heat waves.' },
      { key: 'courts', title: 'Courts', description: 'Courts, prosecution, legal aid.' },
      { key: 'prisons-and-probation', title: 'Prisons and Probation', description: 'Detention, alternatives to it, reintegration.' },
    ],
  },
  {
    key: 'defence-and-foreign-affairs',
    title: 'Defence and Foreign Affairs',
    children: [
      { key: 'armed-forces', title: 'Armed Forces', description: 'Military forces, conscription, military spending.' },
      { key: 'foreign-policy', title: 'Foreign Policy', description: 'Diplomacy, treaties, membership of international bodies.' },
      { key: 'development-aid', title: 'Development Aid', description: 'Aid to other countries.' },
    ],
  },
  {
    key: 'economy',
    title: 'Economy',
    children: [
      { key: 'business-support', title: 'Business Support', description: 'Incentives, grants and services for companies and start-ups.' },
      { key: 'retail-and-markets', title: 'Retail and Markets', description: 'Shops, street markets, bars and restaurants, opening rules.' },
      { key: 'tourism', title: 'Tourism', description: 'Promotion, tourist tax rules, short-term rentals, visitor services.' },
      { key: 'agriculture-and-food', title: 'Agriculture and Food', description: 'Farming, fishing, forestry, food policy.' },
      { key: 'industry-and-construction', title: 'Industry and Construction', description: 'Manufacturing, mining, the building trade.' },
      { key: 'research-and-innovation', title: 'Research and Innovation', description: 'Public research, innovation programmes.' },
      { key: 'consumer-protection', title: 'Consumer Protection', description: 'Consumer rights, gambling, product safety.' },
      { key: 'telecommunications', title: 'Telecommunications', description: 'Broadband, mobile networks, public Wi-Fi.' },
    ],
  },
  {
    key: 'labour',
    title: 'Labour',
    children: [
      { key: 'employment', title: 'Employment Services', description: 'Job centres, placement, job creation schemes.' },
      { key: 'vocational-training', title: 'Vocational Training', description: 'Training for work, apprenticeships.' },
      { key: 'working-conditions', title: 'Working Conditions', description: 'Wages, safety at work, equal treatment.' },
    ],
  },
  {
    key: 'transport-and-infrastructure',
    title: 'Transport and Infrastructure',
    children: [
      {
        key: 'public-transport',
        title: 'Public Transport',
        description: 'Collective transport as a whole, and what fits none of its branches (bus terminals).',
        children: [
          { key: 'metro', title: 'Metro', description: 'The metro network and its lines.' },
          { key: 'surface-networks', title: 'Surface Networks', description: 'Bus, tram and trolleybus networks.' },
          { key: 'fares', title: 'Fares', description: 'Fare systems, passes and concessions.' },
          { key: 'taxis-and-private-hire', title: 'Taxis and Private Hire', description: 'Taxi licences and hire with driver.' },
          {
            key: 'dedicated-transport-services',
            title: 'Dedicated Services',
            description: 'Transport run for one group of users: school buses, transport for people with disabilities.',
          },
        ],
      },
      {
        key: 'roads-and-streets',
        title: 'Roads and Streets',
        description: 'The road network as an asset: upkeep, lighting, signage, and permits to work on or open onto it.',
      },
      {
        key: 'traffic-management',
        title: 'Traffic Management',
        description: 'How traffic is steered as a whole, and what fits none of its branches.',
        children: [
          {
            key: 'access-restrictions',
            title: 'Access Restrictions',
            description: 'Where and when vehicles may enter: limited traffic and low emission zones, road pricing, pedestrian areas, reserved lanes.',
          },
          { key: 'road-safety', title: 'Road Safety', description: 'Speed limits, enforcement, road safety education.' },
          {
            key: 'traffic-control-and-information',
            title: 'Traffic Control and Information',
            description: 'Traffic lights, control rooms, real-time information.',
          },
        ],
      },
      { key: 'parking', title: 'Parking', description: 'On-street and off-street parking, parking permits, towing.' },
      { key: 'cycling', title: 'Cycling', description: 'Cycle network, bicycle parking, services for cyclists.' },
      {
        key: 'shared-and-electric-mobility',
        title: 'Shared and Electric Mobility',
        description: 'Shared bicycles, cars, scooters; charging points.',
      },
      { key: 'freight', title: 'Freight', description: 'Loading bays, exceptional loads, urban logistics.' },
      { key: 'rail', title: 'Rail', description: 'Railways and regional and national train services.' },
      { key: 'aviation', title: 'Aviation', description: 'Airports and air transport.' },
      { key: 'waterways', title: 'Waterways', description: 'Ports, docks and navigation.' },
    ],
  },
  {
    key: 'energy-and-utilities',
    title: 'Energy and Utilities',
    children: [
      { key: 'electricity-and-gas', title: 'Electricity and Gas', description: 'Generation, grids, supply, renewable sources.' },
      { key: 'heating', title: 'Heating', description: 'District heating, rules on heating systems and seasons.' },
      { key: 'energy-efficiency', title: 'Energy Efficiency', description: 'Saving energy in buildings and public assets.' },
      { key: 'water-supply', title: 'Water Supply', description: 'Drinking water, public fountains, water tariffs.' },
      { key: 'sewerage', title: 'Sewerage', description: 'Sewers and waste water treatment.' },
    ],
  },
  {
    key: 'environment',
    title: 'Environment',
    children: [
      { key: 'waste', title: 'Waste', description: 'Collection, recycling, street cleaning, disposal.' },
      { key: 'air-quality', title: 'Air Quality', description: 'Limits on emissions, monitoring, measures on smog days.' },
      { key: 'climate', title: 'Climate', description: 'Cutting emissions and adapting to a changing climate.' },
      { key: 'parks-and-green-spaces', title: 'Parks and Green Spaces', description: 'Parks, gardens, street trees.' },
      { key: 'nature-and-animals', title: 'Nature and Animals', description: 'Protected areas, biodiversity, animal welfare, pets and strays.' },
      { key: 'noise', title: 'Noise', description: 'Noise limits and zoning.' },
      { key: 'rivers-and-flood-protection', title: 'Rivers and Flood Protection', description: 'Rivers, canals, coasts, defences against flooding.' },
    ],
  },
  {
    key: 'housing-and-urban-development',
    title: 'Housing and Urban Development',
    children: [
      { key: 'land-use-planning', title: 'Land Use Planning', description: 'Plans that say what can be built where.' },
      { key: 'building-rules-and-permits', title: 'Building Rules and Permits', description: 'Building codes, permits, inspections.' },
      { key: 'public-housing', title: 'Public Housing', description: 'Homes the government owns or allocates.' },
      { key: 'housing-support', title: 'Housing Support', description: 'Rent subsidies, rent rules, help to buy, evictions.' },
      { key: 'urban-regeneration', title: 'Urban Regeneration', description: 'Renewal of districts, disused areas, squares.' },
      { key: 'public-space', title: 'Public Space', description: 'Use of streets and squares: outdoor seating, stalls, advertising, public toilets.' },
      { key: 'cemeteries', title: 'Cemeteries', description: 'Cemeteries and funeral services.' },
    ],
  },
  {
    key: 'health',
    title: 'Health',
    children: [
      { key: 'primary-care', title: 'Primary Care', description: 'Family doctors, clinics, outpatient services.' },
      { key: 'hospitals', title: 'Hospitals', description: 'Hospitals and emergency care.' },
      { key: 'public-health', title: 'Public Health', description: 'Prevention, vaccination, screening, food and hygiene controls.' },
      { key: 'mental-health-and-addiction', title: 'Mental Health and Addiction', description: 'Mental health services, drugs, alcohol, gambling addiction.' },
      { key: 'medicines-and-pharmacies', title: 'Medicines and Pharmacies', description: 'Medicines, medical devices, pharmacies.' },
    ],
  },
  {
    key: 'education',
    title: 'Education',
    children: [
      { key: 'early-childhood', title: 'Early Childhood', description: 'Nurseries and preschools.' },
      { key: 'schools', title: 'Schools', description: 'Primary and secondary schools, school buildings.' },
      { key: 'higher-education', title: 'Higher Education', description: 'Universities, student grants and housing.' },
      { key: 'adult-education', title: 'Adult Education', description: 'Lifelong learning, language courses.' },
      { key: 'school-services', title: 'School Services', description: 'School meals, before and after school care, support for pupils.' },
    ],
  },
  {
    key: 'social-protection',
    title: 'Social Protection',
    children: [
      { key: 'families-and-children', title: 'Families and Children', description: 'Family allowances, child protection, parenting support.' },
      { key: 'older-people', title: 'Older People', description: 'Home care, residential care, services for older people.' },
      { key: 'disability', title: 'Disability', description: 'Support, benefits and accessibility for people with disabilities.' },
      { key: 'poverty-and-inclusion', title: 'Poverty and Inclusion', description: 'Income support, food aid, social services for people in need.' },
      { key: 'homelessness', title: 'Homelessness', description: 'Shelters and services for people without a home.' },
      { key: 'migration-and-integration', title: 'Migration and Integration', description: 'Reception, asylum, integration services.' },
      { key: 'unemployment-support', title: 'Unemployment Support', description: 'Benefits for people out of work.' },
      { key: 'pensions', title: 'Pensions', description: 'Old age and survivors pensions.' },
    ],
  },
  {
    key: 'culture-sport-and-leisure',
    title: 'Culture, Sport and Leisure',
    children: [
      { key: 'museums-and-heritage', title: 'Museums and Heritage', description: 'Museums, monuments, archives.' },
      { key: 'libraries', title: 'Libraries', description: 'Public libraries.' },
      { key: 'performing-arts-and-events', title: 'Performing Arts and Events', description: 'Theatres, music, festivals, hosted events.' },
      { key: 'sport', title: 'Sport', description: 'Sports facilities, clubs, sport for all.' },
      { key: 'youth', title: 'Youth', description: 'Youth centres and programmes.' },
      { key: 'media', title: 'Media', description: 'Public broadcasting, support for publishing.' },
      { key: 'religion-and-associations', title: 'Religion and Associations', description: 'Places of worship, relations with faiths, support for associations.' },
    ],
  },
]
