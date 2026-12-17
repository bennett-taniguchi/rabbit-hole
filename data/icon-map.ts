// Card → game-icons.net icon name, where the auto-match is wrong or missing.
// Browse names at https://game-icons.net (use the slug from the URL).
// Run `npm run icons -- --report` to see what every card got.

export const CATEGORY_ICONS: Record<string, string> = {
  color: 'paint-bucket',
  shape: 'cube',
  number: 'perspective-dice-six-faces-random',
  element: 'fire',
  trait: 'sparkles',
  being: 'person',
  place: 'treasure-map',
  thing: 'swap-bag',
  food: 'knife-fork',
  landmark: 'greek-temple',
  exercise: 'weight-lifting-up',
  naruto: 'ninja-heroic-stance',
  pokemon: 'circle-claws',
  mario: 'super-mushroom',
  games: 'gamepad',
  starwars: 'death-star',
  marvel: 'mighty-force',
  potter: 'wizard-staff',
  movie: 'film-projector',
  operator: 'upgrade',
};

export const ICON_OVERRIDES: Record<string, string> = {
  // colors — all paint, tinted by the card's color
  Red: 'paint-bucket', Orange: 'paint-bucket', Yellow: 'paint-bucket', Green: 'paint-bucket', Blue: 'paint-bucket',
  Purple: 'paint-bucket', Pink: 'paint-bucket', Black: 'paint-bucket', White: 'paint-bucket', Brown: 'paint-bucket',
  // shapes
  Triangle: 'triangle-target', Star: 'staryu', Spiral: 'spiral-shell', Heart: 'hearts', Sphere: 'glass-ball',
  Line: 'arrow-flights', Cross: 'cross-mark',
  // numbers
  One: 'dice-six-faces-one', Two: 'dice-six-faces-two', Three: 'dice-six-faces-three', Four: 'dice-six-faces-four',
  Five: 'dice-six-faces-five', Six: 'dice-six-faces-six', Seven: 'seven-pointed-star', Eight: 'dice-eight-faces-eight',
  Nine: 'hollow-cat', Ten: 'dice-twenty-faces-twenty',
  // elements
  Water: 'water-drop', Earth: 'stone-pile', Wind: 'whirlwind', Electricity: 'lightning-branches', Ice: 'snowflake-2',
  Light: 'sun-radiations', Darkness: 'evil-moon', Magic: 'magic-swirl',
  // traits
  Tiny: 'magnifying-glass', Fast: 'run', Strong: 'biceps', Future: 'robot-antennas', Spicy: 'chili-pepper',
  Sour: 'cut-lemon', Cold: 'snowflake-1', Evil: 'devil-mask', Cute: 'love-mystery',
  // beings
  Human: 'person', Robot: 'vintage-robot', Princess: 'tiara', Dragon: 'dragon-head', Alien: 'alien-stare',
  Plumber: 'wrench', Dog: 'sitting-dog', Bird: 'eagle-head', Fish: 'double-fish', Shark: 'shark-jaws',
  Dinosaur: 'dinosaur-rex', Bear: 'bear-head', Spider: 'masked-spider',
  // places
  Ocean: 'big-wave', Space: 'ringed-planet', Mountain: 'peaks', City: 'modern-city', Sky: 'cloudy-fork',
  Kitchen: 'cooking-pot', Gym: 'weight', School: 'graduate-cap', Underground: 'mine-wagon', Farm: 'barn',
  // things
  Sword: 'broadsword', Hat: 'top-hat', Mask: 'domino-mask', Book: 'book-cover', Wand: 'fairy-wand',
  Car: 'city-car', Ship: 'sailboat', Clock: 'alarm-clock', Bomb: 'unlit-bomb', Ball: 'soccer-ball',
  Coin: 'two-coins', Stone: 'rock', Metal: 'anvil', Glass: 'glass-ball', Wood: 'wood-pile', Tree: 'oak',
  Flower: 'lotus-flower', Leaf: 'falling-leaf', Egg: 'big-egg', Bone: 'broken-bone', Tears: 'tear-tracks',
  Eye: 'eye-target', Music: 'musical-notes', Camera: 'video-camera', Gem: 'cut-diamond', Pipe: 'pipes',
  Web: 'spider-web',
  // operators
  Strip: 'split-cross', Opposite: 'triple-yin', Evolve: 'upgrade', Young: 'baby-bottle', Good: 'angel-wings',
  // bridge cards
  Refrigerator: 'fridge', Plate: 'knife-fork', Jar: 'covered-jar', Box: 'cardboard-box', 'Video Game': 'game-console',
  Supermarket: 'shopping-cart', 'Fast Food Restaurant': 'soda-can', Park: 'park-bench', Pet: 'paw-heart', Superhero: 'cape',
  Fruit: 'fruit-tree', Hammer: 'claw-hammer', Love: 'heart-wings', Clone: 'dna1', Shell: 'nautilus-shell',
  // food
  Mustard: 'jelly-beans', Mayonnaise: 'mason-jar', 'Hot Sauce': 'chili-pepper', Sushi: 'sushis', Ramen: 'noodles',
  Rice: 'bowl-of-rice', Onigiri: 'bowl-of-rice', Taco: 'knife-fork', Spaghetti: 'noodles', Meatball: 'meat', Pancake: 'saucepan',
  Waffle: 'toaster', Popsicle: 'ice-pop', Lemonade: 'lemon', 'Fried Egg': 'fried-eggs', Omelette: 'fried-eggs',
  'Chicken Nugget': 'chicken-leg', Salad: 'cabbage', Soup: 'bubbling-bowl', Tea: 'teapot', 'Bubble Tea': 'soda-can',
  Curry: 'bowl-of-rice', Guacamole: 'avocado', Marshmallow: 'campfire', "S'mores": 'campfire', 'Cotton Candy': 'cotton-flower',
  'PB&J': 'sandwich', Burrito: 'knife-fork', 'Protein Shake': 'water-bottle', Spinach: 'cabbage', Apple: 'shiny-apple',
  Candy: 'wrapped-sweet', 'Peanut Butter': 'peanut', Milk: 'milk-carton',
  // landmarks
  'Eiffel Tower': 'radio-tower', 'Statue of Liberty': 'liberty-wing', 'Great Wall of China': 'defensive-wall',
  'Pyramids of Giza': 'egyptian-pyramids', Colosseum: 'arena', 'Big Ben': 'clock-tower', 'Taj Mahal': 'samara-mosque',
  'Mount Everest': 'peaks', Stonehenge: 'menhir', 'Machu Picchu': 'mayan-pyramid', 'Golden Gate Bridge': 'suspension-bridge',
  'Christ the Redeemer': 'colombian-statue', 'Niagara Falls': 'waterfall', 'Grand Canyon': 'sea-cliff',
  'Hollywood Sign': 'hanging-sign', 'Mount Rushmore': 'stone-bust', 'Easter Island Heads': 'moai',
  'Burj Khalifa': 'control-tower', 'Tokyo Tower': 'tv-tower', 'Area 51': 'ufo', Atlantis: 'trident',
  'Northern Lights': 'night-sky', 'Las Vegas': 'rolling-dice-cup', Venice: 'canoe',
  // exercises
  'Push-up': 'push', Squat: 'weight-lifting-down', Burpee: 'jump-across', Plank: 'planks', 'Sit-up': 'abdominal-armor',
  'Jumping Jacks': 'star-formation', Lunge: 'leg', Deadlift: 'weight-lifting-up', 'Bench Press': 'weight-lifting-up',
  'Bicep Curl': 'biceps', Yoga: 'meditation', 'Downward Dog': 'meditation', Running: 'run', Marathon: 'run',
  Swimming: 'swimfins', 'Jump Rope': 'jump-across', Boxing: 'boxing-glove', Handstand: 'acrobatic', Karate: 'high-kick',
  'Kung Fu': 'high-kick', Dumbbell: 'weight', Treadmill: 'run', 'Wall Sit': 'brick-wall', 'Mountain Climbers': 'mountain-climbing',
  'Rock Climbing': 'mountain-climbing', Surfing: 'wave-surfer', Skiing: 'ski-boot', Weightlifting: 'weight-lifting-up',
  // Naruto
  Naruto: 'ninja-heroic-stance', Sasuke: 'lightning-saber', Kakashi: 'ninja-mask', 'Sakura Haruno': 'fist',
  Itachi: 'raven', Rasengan: 'vortex', Chidori: 'lightning-helix', Sharingan: 'all-seeing-eye', Kunai: 'thrown-daggers',
  'Hidden Leaf Village': 'maple-leaf', 'Shadow Clone Jutsu': 'dna1', Amaterasu: 'burning-eye', Susanoo: 'spectre',
  Gaara: 'sands-of-time', 'Rock Lee': 'high-kick', Jiraiya: 'frog',
  // Pokémon
  Pikachu: 'mouse', Charmander: 'flaming-claw', Charizard: 'dragon-breath', Squirtle: 'turtle-shell', Bulbasaur: 'sprout',
  Jigglypuff: 'musical-notes', Snorlax: 'sleepy', Mewtwo: 'psychic-waves', Eevee: 'fox-head', Magikarp: 'fried-fish',
  Gyarados: 'sea-serpent', Gengar: 'floating-ghost', Onix: 'rock-golem', Psyduck: 'duck', 'Poké Ball': 'mesh-ball',
  'Ash Ketchum': 'baseball-bat', Thunderbolt: 'focused-lightning', Meowth: 'cat', Lapras: 'plesiosaurus',
  // Mario
  Mario: 'wrench', Luigi: 'ghost-ally', Bowser: 'spiked-shell', Yoshi: 'dinosaur-egg', 'Super Star': 'star-swirl',
  Goomba: 'mushroom-gills', 'Koopa Shell': 'turtle-shell', 'Donkey Kong': 'gorilla', Wario: 'two-coins', Boo: 'ghost',
  'Chain Chomp': 'chain-mail', 'Rainbow Road': 'race-car', 'Mushroom Kingdom': 'mushroom-house',
  // games
  Link: 'elf-helmet', 'Princess Zelda': 'tiara', Ganon: 'boar', 'Master Sword': 'pointy-sword', Sonic: 'hedgehog',
  Tails: 'fox-tail', 'Pac-Man': 'plain-circle', Kirby: 'round-star', Steve: 'wood-axe', Creeper: 'block-house',
  Kratos: 'spartan-helmet', 'Lara Croft': 'pistol-gun', 'Mega Man': 'robot-helmet', Tetris: 'stone-block',
  'Crash Bandicoot': 'wooden-crate', 'Among Us Crewmate': 'astronaut-helmet', Geralt: 'wolf-head', 'Cloud Strife': 'sword-break',
  'Master Chief': 'visored-helm',
  // Star Wars
  'Darth Vader': 'robot-helmet', 'Luke Skywalker': 'light-sabers', Yoda: 'meditation', Grogu: 'baby-face', Lightsaber: 'light-sabers',
  Stormtrooper: 'helmet', 'The Force': 'psychic-waves', Chewbacca: 'bear-head', 'R2-D2': 'robot-antennas',
  'Millennium Falcon': 'falcon-moon', Jedi: 'light-sabers',
  // Marvel
  'Spider-Man': 'spider-mask', Mjolnir: 'thor-hammer', Thor: 'thor-hammer', Hulk: 'muscle-up', 'Captain America': 'american-shield',
  Thanos: 'gauntlet', 'Black Panther': 'saber-toothed-cat-head', Groot: 'tree-face', Deadpool: 'crossed-swords', 'Iron Man': 'iron-mask',
  // Wizarding
  Hogwarts: 'castle', Voldemort: 'snake', Hedwig: 'barn-owl', 'Sorting Hat': 'pointy-hat', Dementor: 'spectre',
  Hagrid: 'beard', Dumbledore: 'wizard-face', 'Harry Potter': 'magic-broom',
  // movies
  Jaws: 'shark-jaws', Titanic: 'sinking-ship', 'Jurassic Park': 'dinosaur-bones', 'The Matrix': 'sunglasses',
  'Toy Story': 'cowboy-boot', 'Finding Nemo': 'clownfish', 'The Lion King': 'lion', Frozen: 'snowman', Shrek: 'ogre',
  Ghostbusters: 'ghost', 'Back to the Future': 'time-trap', Godzilla: 'dinosaur-rex', 'King Kong': 'gorilla',
  'E.T.': 'alien-stare', 'The Wizard of Oz': 'tornado', Ratatouille: 'rat', Up: 'air-balloon', Cars: 'race-car',
  'The Terminator': 'robot-golem', Rocky: 'boxing-glove', 'Indiana Jones': 'whip', 'Pirates of the Caribbean': 'pirate-flag',
  'Spirited Away': 'spark-spirit', 'My Neighbor Totoro': 'oak', 'Kung Fu Panda': 'panda', 'Wall-E': 'tracked-robot',
  'Charlie and the Chocolate Factory': 'chocolate-bar', 'Cloudy with a Chance of Meatballs': 'meat',
  'Ice Age': 'mammoth', 'The Karate Kid': 'high-kick', 'Space Jam': 'basketball-ball', Coco: 'skull-mask',
  Avatar: 'tribal-mask', Inception: 'spinning-top', 'Top Gun': 'jet-fighter', 'Night at the Museum': 'dinosaur-bones',
  Gremlins: 'imp',
};
