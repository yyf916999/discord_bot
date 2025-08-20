const { REST, Routes } = require('discord.js');
const { clientId, guildId, token } = require('./config.json');

const commands = [
  {
    name: 'lunch_time',
    description: 'Creates the daily number poll.',
  },
  {
    name: 'result',
    description: 'Admin command to announce the result and update scores.',
    options: [
      {
        name: 'actual_number',
        type: 3, // STRING type
        description: 'The actual number for the day.',
        required: true,
      },
    ],
  },
  {
    name: 'score',
    description: 'Check your current score.',
  },
  {
    name: 'leaderboard',
    description: 'See the top scores.',
  },
  {
    name: 'stats',
    description: 'Display users correct percentage'
  }
];

const rest = new REST({ version: '10' }).setToken(token);

(async () => {
  try {
    console.log('Started refreshing application (/) commands.');

    await rest.put(
      Routes.applicationGuildCommands(clientId, guildId),
      { body: commands },
    );

    console.log('Successfully reloaded application (/) commands.');
  } catch (error) {
    console.error(error);
  }
})();