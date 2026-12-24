// Command stampcheck prints the app version that the link-time -X stamp
// set (GR-98). The app is a GUI and the website is wasm: neither can
// print a -version as the server does (35.19). scripts/check-stamp.sh
// links this small program with the same stamp, so a -X on a symbol
// that moved, which does nothing, silently, fails the build.
package main

import (
	"fmt"

	"github.com/FourSoulsRepo/server/version"
)

func main() {
	fmt.Println(version.App)
}
