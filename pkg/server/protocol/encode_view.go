package protocol

import (
	"strconv"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// ViewJSON writes a game view as clients read it. The server keeps the
// judge view of every step in the record with it (ADR 031, 1.4).
func ViewJSON(v engine.GameView) []byte {
	return appendView(make([]byte, 0, 4096), v)
}

// appendView writes the game view as encoding/json writes it. Its lists of
// players, slots and cards are written by hand; the rest by encoding/json.
func appendView(b []byte, v engine.GameView) []byte {
	b = append(b, `{"players":`...)
	b = appendList(b, v.Players, appendPlayer)
	b = append(b, `,"shop":`...)
	b = appendList(b, v.Shop, appendSlot)
	b = append(b, `,"monsters":`...)
	b = appendList(b, v.Monsters, appendSlot)
	b = append(b, `,"deck_sizes":`...)
	b = appendInts(b, v.DeckSizes[:])
	if len(v.Rooms) > 0 {
		b = append(b, `,"rooms":`...)
		b = appendList(b, v.Rooms, appendSlot)
	}
	if len(v.Bosses) > 0 {
		b = append(b, `,"bosses":`...)
		b = appendList(b, v.Bosses, appendSlot)
	}
	if len(v.Minions) > 0 {
		b = append(b, `,"minions":`...)
		b = appendList(b, v.Minions, appendSlot)
	}
	b = append(b, `,"discards":`...)
	b = appendCardPtrs(b, v.Discards[:])
	b = append(b, `,"discard_sizes":`...)
	b = appendInts(b, v.DiscardSizes[:])
	if len(v.BonusSouls) > 0 {
		b = append(b, `,"bonus_souls":`...)
		b = appendList(b, v.BonusSouls, appendCard)
	}
	b = append(b, `,"stack":`...)
	b = appendStack(b, v.Stack)
	b = append(b, `,"turn":`...)
	b = appendTurn(b, v.Turn)
	b = append(b, `,"waiting":`...)
	b = appendPrompt(b, v.Waiting)
	if v.Over {
		b = append(b, `,"over":true`...)
	}
	if len(v.Winners) > 0 {
		b = append(b, `,"winners":`...)
		b = appendIntList(b, v.Winners)
	}
	if len(v.Teams) > 0 { // a 2 vs 2 game (ADR 040, item 4.7)
		b = append(b, `,"teams":`...)
		b = appendIntList(b, v.Teams)
	}
	b = append(b, `,"win_souls":`...)
	b = strconv.AppendInt(b, int64(v.WinSouls), 10)
	if v.Revealed != nil {
		b = append(b, `,"revealed":`...)
		b = appendCard(b, *v.Revealed)
	}
	if v.Subject != nil {
		b = append(b, `,"subject":`...)
		b = appendCard(b, *v.Subject)
	}
	if len(v.Ordering) > 0 {
		b = append(b, `,"ordering":`...)
		b = appendList(b, v.Ordering, appendCard)
	}
	if len(v.Options) > 0 {
		b = append(b, `,"options":`...)
		b = appendOptions(b, v.Options)
	}
	if v.Activating != nil {
		b = append(b, `,"activating":`...)
		b = strconv.AppendInt(b, int64(*v.Activating), 10)
	}
	if len(v.Modes) > 0 {
		b = appendMarshaled(b, `,"modes":`, v.Modes)
	}
	if len(v.Passed) > 0 {
		b = append(b, `,"passed":`...)
		b = appendIntList(b, v.Passed)
	}
	if len(v.Responding) > 0 {
		b = append(b, `,"responding":`...)
		b = appendIntList(b, v.Responding)
	}
	if v.Attack != nil {
		b = appendMarshaled(b, `,"attack":`, v.Attack)
	}
	if v.Buying {
		b = append(b, `,"buying":true`...)
	}
	if v.RandomAttack { // 19.311: never sent before
		b = append(b, `,"random_attack":true`...)
	}
	if v.Owed != nil {
		b = append(b, `,"owed":`...)
		b = appendOwed(b, *v.Owed)
	}
	if v.FirstRoll != nil {
		b = appendMarshaled(b, `,"first_roll":`, v.FirstRoll)
	}
	if v.Challenge != nil {
		b = appendMarshaled(b, `,"challenge":`, v.Challenge)
	}
	return append(b, '}')
}

// appendOwed writes the owed attack as encoding/json writes it (37.26).
func appendOwed(b []byte, o engine.OwedView) []byte {
	mark := len(b)
	if len(o.Targets) > 0 {
		b = append(b, `,"targets":`...)
		b = appendIntList(b, o.Targets)
	}
	if o.Deck {
		b = append(b, `,"deck":true`...)
	}
	b = appendIntIfSet(b, "left", o.Left)
	if o.Random {
		b = append(b, `,"random":true`...)
	}
	return closeOptional(b, mark)
}

// appendPlayer writes a player view as encoding/json writes it.
func appendPlayer(b []byte, p engine.PlayerView) []byte {
	b = append(b, `{"id":`...)
	b = strconv.AppendInt(b, int64(p.ID), 10)
	b = append(b, `,"character":`...)
	b = appendCard(b, p.Character)
	b = append(b, `,"hp":`...)
	b = strconv.AppendInt(b, int64(p.HP), 10)
	b = append(b, `,"atk":`...)
	b = strconv.AppendInt(b, int64(p.ATK), 10)
	b = append(b, `,"cents":`...)
	b = strconv.AppendInt(b, int64(p.Cents), 10)
	b = append(b, `,"souls":`...)
	b = strconv.AppendInt(b, int64(p.Souls), 10)
	if p.Dead {
		b = append(b, `,"dead":true`...)
	}
	b = append(b, `,"in_play":`...)
	b = appendList(b, p.InPlay, appendCard)
	b = append(b, `,"hand_size":`...)
	b = strconv.AppendInt(b, int64(p.HandSize), 10)
	if len(p.Hand) > 0 {
		b = append(b, `,"hand":`...)
		b = appendList(b, p.Hand, appendCard)
	}
	b = append(b, `,"loot_plays":`...)
	b = strconv.AppendInt(b, int64(p.LootPlays), 10)
	b = append(b, `,"attacks":`...)
	b = strconv.AppendInt(b, int64(p.Attacks), 10)
	b = append(b, `,"purchases":`...)
	b = strconv.AppendInt(b, int64(p.Purchases), 10)
	if p.TreasureTop != nil {
		b = append(b, `,"treasure_top":`...)
		b = appendCard(b, *p.TreasureTop)
	}
	b = append(b, `,"printed_hp":`...)
	b = strconv.AppendInt(b, int64(p.PrintedHP), 10)
	b = append(b, `,"printed_atk":`...)
	b = strconv.AppendInt(b, int64(p.PrintedATK), 10)
	if len(p.Sources) > 0 {
		b = append(b, `,"sources":`...)
		b = appendStatSources(b, p.Sources)
	}
	if len(p.Counters) > 0 {
		b = append(b, `,"counters":`...)
		b = appendCounters(b, p.Counters)
	}
	return append(b, '}')
}

// appendSlot writes a table slot as encoding/json writes it.
func appendSlot(b []byte, s engine.SlotView) []byte {
	b = append(b, '{')
	sep := byte(0)
	if s.Top != nil {
		b = append(b, `"top":`...)
		b = appendCard(b, *s.Top)
		sep = ','
	}
	if len(s.Covered) > 0 {
		if sep != 0 {
			b = append(b, sep)
		}
		b = append(b, `"covered":`...)
		b = appendList(b, s.Covered, appendCard)
	}
	return append(b, '}')
}

// appendTurn writes the turn as encoding/json writes it.
func appendTurn(b []byte, t engine.Turn) []byte {
	b = append(b, `{"active":`...)
	b = strconv.AppendInt(b, int64(t.Active), 10)
	b = append(b, `,"number":`...)
	b = strconv.AppendInt(b, int64(t.Number), 10)
	b = append(b, `,"step":`...)
	b = strconv.AppendInt(b, int64(t.Step), 10)
	b = append(b, `,"loot_plays":`...)
	b = strconv.AppendInt(b, int64(t.LootPlays), 10)
	b = append(b, `,"attacks":`...)
	b = strconv.AppendInt(b, int64(t.Attacks), 10)
	b = append(b, `,"purchases":`...)
	b = strconv.AppendInt(b, int64(t.Purchases), 10)
	b = appendIntIfSet(b, "attack_rolls", t.AttackRolls)
	b = appendIntIfSet(b, "bonus_loot_used", t.BonusLootUsed)
	b = appendIntIfSet(b, "bonus_attacks_used", t.BonusAttacksUsed)
	b = appendIntIfSet(b, "bonus_purchases_used", t.BonusPurchasesUsed)
	b = appendIntIfSet(b, "must_attack", int(t.MustAttack))
	if len(t.MustAttackMore) > 0 {
		b = append(b, `,"must_attack_more":`...)
		b = appendIntList(b, t.MustAttackMore)
	}
	b = appendIntIfSet(b, "manual_attack", int(t.ManualAttack))
	if len(t.ManualMore) > 0 {
		b = append(b, `,"manual_more":`...)
		b = appendIntList(b, t.ManualMore)
	}
	b = appendIntIfSet(b, "must_attacks", t.MustAttacks)
	b = appendIntIfSet(b, "must_attack_deck", t.MustAttackDeck)
	if len(t.MustAttackOneOfCards) > 0 {
		b = append(b, `,"must_attack_one_of_cards":`...)
		b = appendStrings(b, t.MustAttackOneOfCards)
	}
	if len(t.MustAttackMoreOf) > 0 {
		b = appendMarshaled(b, `,"must_attack_more_of":`, t.MustAttackMoreOf)
	}
	if t.RandomAttackMade {
		b = append(b, `,"random_attack_made":true`...)
	}
	b = appendIntIfSet(b, "deck_attacks", t.DeckAttacks)
	if t.AttackNow {
		b = append(b, `,"attack_now":true`...)
	}
	b = appendIntIfSet(b, "deck_attacks_made", t.DeckAttacksMade)
	b = appendIntIfSet(b, "shop_bought", t.ShopBought)
	if t.FreeShopItem {
		b = append(b, `,"free_shop_item":true`...)
	}
	if t.EndDeclared {
		b = append(b, `,"end_declared":true`...)
	}
	if t.DeathEnd {
		b = append(b, `,"death_end":true`...)
	}
	if len(t.NextHelpers) > 0 {
		b = append(b, `,"next_helpers":`...)
		b = appendIntList(b, t.NextHelpers)
	}
	if len(t.NextShare) > 0 {
		b = append(b, `,"next_share":`...)
		b = appendIntList(b, t.NextShare)
	}
	if t.MonsterDied {
		b = append(b, `,"monster_died":true`...)
	}
	if t.RoomReplaced {
		b = append(b, `,"room_replaced":true`...)
	}
	if len(t.LateRooms) > 0 {
		b = append(b, `,"late_rooms":`...)
		b = appendIntList(b, t.LateRooms)
	}
	if t.Entered {
		b = append(b, `,"entered":true`...)
	}
	return append(b, '}')
}

// appendIntIfSet writes ,"key":n when n is not zero, as an omitempty int.
func appendIntIfSet(b []byte, key string, n int) []byte {
	if n == 0 {
		return b
	}
	b = append(b, `,"`...)
	b = append(b, key...)
	b = append(b, `":`...)
	return strconv.AppendInt(b, int64(n), 10)
}

// appendInts writes a list of ints as a JSON array.
func appendInts(b []byte, ns []int) []byte {
	b = append(b, '[')
	for i, n := range ns {
		if i > 0 {
			b = append(b, ',')
		}
		b = strconv.AppendInt(b, int64(n), 10)
	}
	return append(b, ']')
}

// appendCardPtrs writes a list of optional cards: null for a nil card.
func appendCardPtrs(b []byte, cs []*engine.CardView) []byte {
	b = append(b, '[')
	for i, c := range cs {
		if i > 0 {
			b = append(b, ',')
		}
		if c == nil {
			b = append(b, "null"...)
		} else {
			b = appendCard(b, *c)
		}
	}
	return append(b, ']')
}

// appendPrompt writes the prompt the game waits on as encoding/json writes
// it. The question is left out when it has no line (omitzero).
func appendPrompt(b []byte, p engine.Prompt) []byte {
	b = append(b, `{"kind":`...)
	b = strconv.AppendInt(b, int64(p.Kind), 10)
	b = append(b, `,"player":`...)
	b = strconv.AppendInt(b, int64(p.Player), 10)
	b = appendIntIfSet(b, "count", p.Count)
	if len(p.Options) > 0 {
		b = append(b, `,"options":`...)
		b = appendMsgs(b, p.Options)
	}
	if p.Purpose != 0 {
		b = append(b, `,"purpose":`...)
		b = strconv.AppendInt(b, int64(p.Purpose), 10)
	}
	if !p.Text.IsZero() {
		b = append(b, `,"text":`...)
		b = appendMsg(b, p.Text)
	}
	if p.Look != nil {
		b = append(b, `,"look":`...)
		mark := len(b)
		b = appendIntIfSet(b, "deck", int(p.Look.Deck))
		b = appendIntIfSet(b, "count", p.Look.Count)
		b = closeOptional(b, mark)
	}
	if len(p.Players) > 0 { // 19.311: never sent before
		b = append(b, `,"players":`...)
		b = appendIntList(b, p.Players)
	}
	if p.Roller != nil {
		b = append(b, `,"roller":`...)
		b = strconv.AppendInt(b, int64(*p.Roller), 10)
	}
	return append(b, '}')
}
