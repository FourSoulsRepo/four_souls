//go:build js && wasm

// Command website exposes the rules engine to the rules website.
// It runs in the browser as WebAssembly; there is no web server.
// Build it with -tags embed, so the card data is inside (mise run site);
// with -tags "embed cardimages" it has the card thumbnails too (ADR 038).
package main

import (
	"io/fs"
	"syscall/js"

	"github.com/FourSoulsRepo/four_souls/internal/website"
)

func main() {
	thumbs := thumbnails()
	api := map[string]any{
		"version": export(func(js.Value) string { return website.Version() }),
		"sets":    export(func(js.Value) string { return website.SetsJSON() }),
		"cards":   export(func(js.Value) string { return website.EmbeddedCards(thumbs) }),
		"image":   image(thumbs),
		"check": export(func(args js.Value) string {
			if args.Length() < 1 || args.Index(0).Type() != js.TypeString {
				return `{"error":"check needs the payload as a string"}`
			}
			return website.Check(args.Index(0).String())
		}),
		"hp": export(func(args js.Value) string {
			if args.Length() < 1 || args.Index(0).Type() != js.TypeString {
				return `{"error":"hp needs the payload as a string"}`
			}
			return website.HP(args.Index(0).String())
		}),
		"monsterHP": export(func(args js.Value) string {
			if args.Length() < 1 || args.Index(0).Type() != js.TypeString {
				return `{"error":"monsterHP needs the payload as a string"}`
			}
			return website.MonsterHP(args.Index(0).String())
		}),
		"stack": export(func(args js.Value) string {
			if args.Length() < 1 || args.Index(0).Type() != js.TypeString {
				return `{"error":"stack needs the data as a string"}`
			}
			return website.Stack(args.Index(0).String())
		}),
		"notice": export(func(js.Value) string { return website.Notice() }),
	}
	js.Global().Set("fourSouls", js.ValueOf(api))

	// Keep the Go runtime alive so JavaScript can call exported functions.
	select {}
}

// export wraps f for JavaScript: it gets the call's arguments as an
// array and returns a JSON string; a panic becomes an error answer.
func export(f func(args js.Value) string) js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) any {
		var out string
		func() {
			defer website.Recover(&out)
			list := make([]any, len(args))
			for i, a := range args {
				list[i] = a
			}
			out = f(js.ValueOf(list))
		}()
		return out
	})
}

// image is fourSouls.image(path): the thumbnail's bytes as a Uint8Array,
// or null when the build has no images or the path names none. It
// answers bytes, not JSON: the page makes an object URL of them.
func image(thumbs fs.FS) js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) (out any) {
		out = js.Null()
		defer func() {
			if recover() != nil {
				out = js.Null()
			}
		}()
		if len(args) < 1 || args[0].Type() != js.TypeString {
			return out
		}
		b := website.Image(thumbs, args[0].String())
		if b == nil {
			return out
		}
		arr := js.Global().Get("Uint8Array").New(len(b))
		js.CopyBytesToJS(arr, b)
		return arr
	})
}
