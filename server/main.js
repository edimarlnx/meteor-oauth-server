import { Meteor } from 'meteor/meteor';
import { Accounts } from 'meteor/accounts-base';
import { LinksCollection } from '/imports/api/links';
import './oauth2server';

async function insertLink({ title, url }) {
  await LinksCollection.insertAsync({ title, url, createdAt: new Date() });
}

Meteor.startup(async () => {
  // If the Links collection is empty, add some data.
  if (await LinksCollection.find().countAsync() === 0) {
    await insertLink({
      title: 'Do the Tutorial',
      url: 'https://react-tutorial.meteor.com/simple-todos/01-creating-app.html',
    });

    await insertLink({
      title: 'Follow the Guide',
      url: 'https://guide.meteor.com',
    });

    await insertLink({
      title: 'Read the Docs',
      url: 'https://docs.meteor.com',
    });

    await insertLink({
      title: 'Discussions',
      url: 'https://forums.meteor.com',
    });
  }

  // We publish the entire Links collection to all clients.
  // In order to be fetched in real-time to the clients
  Meteor.publish("links", function () {
    return LinksCollection.find();
  });

  // Seed test users for the OAuth login flow.
  // Org memberships are managed in Grafana directly via the grafana-init service;
  // no org data is stored in Meteor.
  const testUsers = [
    {
      username: 'testuser',
      email: 'testuser@example.com',
      password: 'testpassword',
      profile: { firstName: 'Test', lastName: 'User' }
    },
    {
      username: 'testuser2',
      email: 'testuser2@example.com',
      password: 'testpassword2',
      profile: { firstName: 'Test', lastName: 'User 2' }
    }
  ];

  for (const u of testUsers) {
    const existing = Accounts.findUserByUsername(u.username);
    if (!existing) {
      Accounts.createUser(u);
    }
  }
});
