-- The account the API uses. It can change rows, but not tables.
CREATE ROLE painthands_app LOGIN PASSWORD 'painthands_app_local';

-- For `npm test`, so tests never touch your own pins
CREATE DATABASE painthands_test;
