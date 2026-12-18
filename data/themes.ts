// Theme Rush: "make as many cards as you can that are ___".
// Members are hand-picked; run `npm run themes -- suggest` to see likely misses
// (embedding + Wikipedia-category candidates). Starting decks are generated.

export interface ThemeDef {
  id: string;
  name: string;
  /** game-icons.net icon name */
  icon: string;
  /** shown as "Make things that are …" */
  prompt: string;
  members: string[];
}

export const THEMES: ThemeDef[] = [
  {
    id: 'red', name: 'Seeing Red', icon: 'heart-drop', prompt: 'red',
    members: [
      'Ketchup', 'Tomato', 'Hot Sauce', 'Apple', 'Strawberry', 'Watermelon', 'Blood', 'Heart', 'Love', 'Steak', 'Bacon',
      'Mario', 'Sharingan', 'Iron Man', 'Spider-Man', 'Deadpool', 'Poké Ball', 'Super Mushroom', 'Magikarp', 'Knuckles',
      'Gaara', 'Golden Gate Bridge', 'Tokyo Tower', 'Cars', 'Captain America', 'Fire Flower', 'Darth Vader', 'Fire',
      'Spicy', 'Volcano', 'Charmander',
    ],
  },
  {
    id: 'yellow', name: 'Mellow Yellow', icon: 'sun', prompt: 'yellow',
    members: [
      'Mustard', 'Banana', 'Lemon', 'Lemonade', 'Corn', 'Cheese', 'Honey', 'Popcorn', 'Fried Egg', 'Pancake', 'Waffle',
      'Pikachu', 'Psyduck', 'Pac-Man', 'Golden Snitch', 'Gold', 'Coin', 'Triforce', 'Super Star', 'Wario', 'Bee', 'Sun',
      'Star', 'Thunderbolt', 'Electricity', 'Naruto', 'Omelette',
    ],
  },
  {
    id: 'hot', name: 'Too Hot', icon: 'fire', prompt: 'hot or spicy',
    members: [
      'Fire', 'Sun', 'Volcano', 'Desert', 'Coffee', 'Tea', 'Soup', 'Curry', 'Hot Sauce', 'Taco', 'Burrito', 'Toast',
      'Charizard', 'Charmander', 'Dragon', 'Fire Flower', 'Amaterasu', 'Bowser', 'Mount Fuji', 'Spicy', 'Ramen',
      "S'mores", 'Pizza', 'French Fries', 'Fried Egg', 'Steak', 'Bacon', 'Kitchen', 'Chef', 'Hot Dog',
    ],
  },
  {
    id: 'villains', name: 'Villain Arc', icon: 'devil-mask', prompt: 'villains or evil',
    members: [
      'Evil', 'Bowser', 'Ganon', 'Wario', 'Darth Vader', 'Thanos', 'Voldemort', 'Itachi', 'Dementor', 'Stormtrooper',
      'Death Star', 'Goomba', 'Boo', 'Creeper', 'Meowth', 'The Terminator', 'Jaws', 'Zombie', 'Gremlins', 'Chain Chomp',
      'Mewtwo', 'Gengar', 'Nine-Tailed Fox', 'Koopa Shell', 'Poison', 'Darkness', 'Bomb', 'Pirate',
      'Ghost', 'Snake', 'Spider', 'Shark', 'Dragon', 'Rat', 'Mask', 'Blood',
    ],
  },
  {
    id: 'sweet', name: 'Sweet Tooth', icon: 'cake-slice', prompt: 'sweet treats',
    members: [
      'Sweet', 'Ice Cream', 'Popsicle', 'Chocolate', 'Cake', 'Cookie', 'Donut', 'Candy', 'Cotton Candy', 'Marshmallow',
      "S'mores", 'Honey', 'Pancake', 'Waffle', 'Jelly', 'Bubble Tea', 'Strawberry', 'Charlie and the Chocolate Factory',
      'Lemonade', 'PB&J', 'Fruit Salad', 'Watermelon', 'Banana', 'Apple', 'Peanut Butter', 'Energy Drink',
    ],
  },
  {
    id: 'breakfast', name: 'Breakfast Club', icon: 'fried-eggs', prompt: 'breakfast foods',
    members: [
      'Egg', 'Fried Egg', 'Omelette', 'Pancake', 'Waffle', 'Toast', 'Bacon', 'Coffee', 'Milk', 'Tea', 'Bread', 'Banana',
      'Honey', 'Peanut Butter', 'Jelly', 'Donut', 'Avocado', 'Apple', 'Strawberry', 'Fruit Salad', 'Protein Shake', 'Potato',
    ],
  },
  {
    id: 'ocean', name: 'Under the Sea', icon: 'big-wave', prompt: 'from the water',
    members: [
      'Water', 'Ocean', 'Fish', 'Shark', 'Squirtle', 'Lapras', 'Gyarados', 'Magikarp', 'Jaws', 'Finding Nemo', 'Titanic',
      'Ship', 'Pirate', 'Atlantis', 'Island', 'Surfing', 'Swimming', 'Niagara Falls', 'Venice', 'Turtle', 'Sushi', 'Shell',
      'Pirates of the Caribbean', 'Frog', 'Psyduck', 'Ice', 'Tears', 'Koopa Shell', 'Lemonade',
    ],
  },
  {
    id: 'giants', name: 'Big Energy', icon: 'giant', prompt: 'giant',
    members: [
      'Giant', 'Godzilla', 'King Kong', 'Snorlax', 'Onix', 'Gyarados', 'Hulk', 'Hagrid', 'Susanoo', 'Nine-Tailed Fox',
      'Dinosaur', 'Gorilla', 'Mount Everest', 'Burj Khalifa', 'Statue of Liberty', 'Christ the Redeemer',
      'Easter Island Heads', 'Great Wall of China', 'Pyramids of Giza', 'Death Star', 'Titanic', 'Donkey Kong', 'Thanos',
      'Bowser', 'Mount Fuji', 'Big Ben', 'Eiffel Tower', 'Mountain', 'Dragon', 'Charizard', 'Groot',
    ],
  },
  {
    id: 'ancient', name: 'Ancient History', icon: 'ancient-ruins', prompt: 'ancient',
    members: [
      'Ancient', 'Pyramids of Giza', 'Sphinx', 'Colosseum', 'Stonehenge', 'Machu Picchu', 'Great Wall of China',
      'Easter Island Heads', 'Atlantis', 'Dinosaur', 'Jurassic Park', 'Indiana Jones', 'Lara Croft', 'Kratos', 'Yoda',
      'Dumbledore', 'Master Sword', 'Triforce', 'Bone', 'Ice Age', 'Night at the Museum', 'Knight', 'Castle', 'King',
      'Leaning Tower of Pisa', 'Stone', 'Book',
    ],
  },
  {
    id: 'flying', name: 'Sky High', icon: 'feathered-wing', prompt: 'things that fly',
    members: [
      'Bird', 'Owl', 'Dragon', 'Rocket', 'Top Gun', 'Up', 'Hedwig', 'Golden Snitch', 'Quidditch', 'Charizard',
      'Millennium Falcon', 'Iron Man', 'Thor', 'Tails', 'Bee', 'Ghost', 'Boo', 'Gengar', 'Kirby', 'Sky', 'Wind',
      'Death Star', 'Alien', 'E.T.', 'Dementor', 'Super Star', 'Wall-E', 'Spider-Man', 'Doctor Strange',
    ],
  },
  {
    id: 'spooky', name: 'Spooky Season', icon: 'ghost', prompt: 'spooky',
    members: [
      'Ghost', 'Boo', 'Gengar', 'Luigi', 'Dementor', 'Zombie', 'Darkness', 'Bone', 'Coco', 'Ghostbusters', 'Spider', 'Web',
      'Poison', 'Voldemort', 'Gremlins', 'Creeper', 'Moon', 'Snake', 'Owl', 'Itachi', 'Amaterasu', 'Blood', 'Evil',
      'Mask', 'Rat', 'Cat', 'Night at the Museum', 'Spirited Away', 'Underground',
    ],
  },
  {
    id: 'electric', name: 'Shock Value', icon: 'lightning-branches', prompt: 'electric',
    members: [
      'Electricity', 'Pikachu', 'Thunderbolt', 'Chidori', 'Thor', 'Mjolnir', 'Lightsaber', 'Robot', 'Harry Potter',
      'Sasuke', 'Kakashi', 'Energy Drink', 'Light', 'Back to the Future', 'Mega Man', 'R2-D2', 'Iron Man', 'Wall-E',
      'The Terminator', 'The Matrix', 'Car', 'Northern Lights', 'Rainbow Road', 'Sonic', 'Las Vegas', 'Treadmill',
      'Camera', 'City', 'Tokyo Tower', 'Future',
    ],
  },
  {
    id: 'gym', name: 'Gym Rat', icon: 'weight-lifting-up', prompt: 'workout-worthy',
    members: [
      'Push-up', 'Pull-up', 'Squat', 'Burpee', 'Plank', 'Sit-up', 'Jumping Jacks', 'Lunge', 'Deadlift', 'Bench Press',
      'Bicep Curl', 'Yoga', 'Downward Dog', 'Running', 'Sprint', 'Marathon', 'Swimming', 'Cycling', 'Boxing', 'Jump Rope',
      'Handstand', 'Cartwheel', 'Karate', 'Kung Fu', 'Dumbbell', 'Treadmill', 'Wall Sit', 'Mountain Climbers',
      'Rock Climbing', 'Surfing', 'Skiing', 'Weightlifting', 'Protein Shake', 'Energy Drink', 'Spinach', 'Rocky',
      'Rock Lee', 'Hulk', 'Strong', 'Gym', 'The Karate Kid', 'Kung Fu Panda',
    ],
  },
  {
    id: 'naruto', name: 'Believe It', icon: 'ninja-heroic-stance', prompt: 'from the ninja world',
    members: [
      'Naruto', 'Sasuke', 'Kakashi', 'Sakura Haruno', 'Itachi', 'Rasengan', 'Chidori', 'Sharingan', 'Shuriken', 'Kunai',
      'Nine-Tailed Fox', 'Hidden Leaf Village', 'Shadow Clone Jutsu', 'Amaterasu', 'Susanoo', 'Gaara', 'Rock Lee',
      'Jiraiya', 'Ninja', 'Ramen',
    ],
  },
  {
    id: 'pokemon', name: 'Catch Them', icon: 'mesh-ball', prompt: 'Pokémon',
    members: [
      'Pikachu', 'Charmander', 'Charizard', 'Squirtle', 'Bulbasaur', 'Jigglypuff', 'Snorlax', 'Mewtwo', 'Eevee',
      'Magikarp', 'Gyarados', 'Gengar', 'Onix', 'Psyduck', 'Poké Ball', 'Ash Ketchum', 'Thunderbolt', 'Meowth', 'Lapras',
    ],
  },
  {
    id: 'mario', name: 'Mushroom Kingdom', icon: 'super-mushroom', prompt: 'from the Mushroom Kingdom',
    members: [
      'Mario', 'Luigi', 'Princess Peach', 'Bowser', 'Yoshi', 'Toad', 'Super Mushroom', 'Fire Flower', 'Super Star',
      'Goomba', 'Koopa Shell', 'Warp Pipe', 'Donkey Kong', 'Wario', 'Boo', 'Chain Chomp', 'Rainbow Road',
      'Mushroom Kingdom', 'Plumber', 'Mushroom',
    ],
  },
  {
    id: 'space', name: 'Far, Far Away', icon: 'ringed-planet', prompt: 'from outer space',
    members: [
      'Darth Vader', 'Luke Skywalker', 'Yoda', 'Grogu', 'Lightsaber', 'Death Star', 'Stormtrooper', 'The Force',
      'Chewbacca', 'R2-D2', 'Millennium Falcon', 'Jedi', 'Space', 'Moon', 'Sun', 'Star', 'Alien', 'Rocket', 'E.T.',
      'Wall-E', 'Avatar', 'Master Chief', 'Samus', 'Among Us Crewmate', 'Thanos', 'Space Jam', 'Area 51', 'Rainbow Road',
      'Northern Lights', 'Sky', 'Robot', 'Future', 'Sphere',
    ],
  },
  {
    id: 'heroes', name: 'Assemble', icon: 'mighty-force', prompt: 'heroes',
    members: [
      'Iron Man', 'Spider-Man', 'Thor', 'Hulk', 'Captain America', 'Black Panther', 'Groot', 'Wolverine', 'Deadpool',
      'Doctor Strange', 'Mario', 'Link', 'Sonic', 'Mega Man', 'Master Chief', 'Samus', 'Luke Skywalker', 'Harry Potter',
      'Naruto', 'Knight', 'Pikachu', 'Kirby', 'Jedi', 'Ash Ketchum', 'Lara Croft', 'Geralt', 'Cloud Strife',
    ],
  },
  {
    id: 'wizarding', name: 'Spellbound', icon: 'wizard-staff', prompt: 'magical',
    members: [
      'Harry Potter', 'Hogwarts', 'Voldemort', 'Golden Snitch', 'Quidditch', 'Hedwig', 'Sorting Hat', 'Dementor', 'Hagrid',
      'Dumbledore', 'Wizard', 'Magic', 'Wand', 'Doctor Strange', 'The Force', 'Dragon', 'Frozen', 'The Wizard of Oz',
      'Triforce', 'Princess Zelda', 'Master Sword', 'Super Star', 'Chaos Emerald', 'Infinity Gauntlet', 'Spirited Away',
      'Ghost', 'Castle', 'Princess',
      'Owl', 'Book', 'Hat', 'Gem', 'Crown', 'Atlantis', 'Mushroom', 'Spiral',
    ],
  },
  {
    id: 'movies', name: 'Movie Night', icon: 'film-projector', prompt: 'movies',
    members: [
      'Jaws', 'Titanic', 'Jurassic Park', 'The Matrix', 'Toy Story', 'Finding Nemo', 'The Lion King', 'Frozen', 'Shrek',
      'Ghostbusters', 'Back to the Future', 'Godzilla', 'King Kong', 'E.T.', 'The Wizard of Oz', 'Ratatouille', 'Up',
      'Cars', 'The Terminator', 'Rocky', 'Indiana Jones', 'Pirates of the Caribbean', 'Spirited Away',
      'My Neighbor Totoro', 'Kung Fu Panda', 'Wall-E', 'Charlie and the Chocolate Factory',
      'Cloudy with a Chance of Meatballs', 'Ice Age', 'The Karate Kid', 'Space Jam', 'Coco', 'Avatar', 'Inception',
      'Top Gun', 'Night at the Museum', 'Gremlins', 'Camera', 'Popcorn', 'Hollywood Sign',
    ],
  },
];
