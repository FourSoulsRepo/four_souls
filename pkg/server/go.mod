module github.com/FourSoulsRepo/server

go 1.27.3

require (
	github.com/FourSoulsRepo/card_db v0.0.0
	github.com/FourSoulsRepo/record v0.0.0
	github.com/FourSoulsRepo/rules_engine v0.5.21-0.20261223210736-e69aea3e1fe9
	github.com/gorilla/websocket v1.5.3
)

replace github.com/FourSoulsRepo/card_db => ../card_db

replace github.com/FourSoulsRepo/record => ../record
