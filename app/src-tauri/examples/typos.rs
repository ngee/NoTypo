//! Quality test for the real Check code path:  ANTHROPIC_API_KEY=... cargo run --example typos [model]
use notypo_lib::claude;

#[tokio::main]
async fn main() {
    let key = std::env::var("ANTHROPIC_API_KEY").expect("set ANTHROPIC_API_KEY");
    let model = std::env::args().nth(1).unwrap_or("claude-haiku-5-5".into());
    let cases: [(&str, &str); 16] = [
        ("Der dumme Hunt bellt laut.", "Der dumme Hund bellt laut."),
        ("Mein Hunt ist sehr lieb und spielt gern im Garten.", "Mein Hund ist sehr lieb und spielt gern im Garten."),
        ("Wir haben ein neues Hasu gekauft.", "Wir haben ein neues Haus gekauft."),
        ("Gestern bin ich ins kino gegangen und der Film war sehr spannent.", "Gestern bin ich ins Kino gegangen und der Film war sehr spannend."),
        ("Ich habe das Buch gelessen, das du mir empfohlen hast.", "Ich habe das Buch gelesen, das du mir empfohlen hast."),
        ("Ich glaube, das er morgen kommt.", "Ich glaube, dass er morgen kommt."),
        ("Please send me teh report by Friday.", "Please send me the report by Friday."),
        ("The dog is verry happy because it recieved a treat.", "The dog is very happy because it received a treat."),
        ("She dont like coffee in the evening.", "She doesn't like coffee in the evening."),
        ("J'habite dans une grande maisson près de la mer.", "J'habite dans une grande maison près de la mer."),
        ("Le chien est très content, il a mangé son repas avec apétit.", "Le chien est très content, il a mangé son repas avec appétit."),
        ("Nous avons visité la Tour Eiffel hier soir.", "Nous avons visité la Tour Eiffel hier soir."),
        ("Der Hund bellt laut, weil der Postbote kommt.", "Der Hund bellt laut, weil der Postbote kommt."),
        ("Das Meeting ist morgen um zehn Uhr, bitte bring den Laptop mit.", "Das Meeting ist morgen um zehn Uhr, bitte bring den Laptop mit."),
        ("I'll email the PDF to Jürgen and María tomorrow.", "I'll email the PDF to Jürgen and María tomorrow."),
        ("Dem Mann seinen Hund haben wir gesehen.", "Dem Mann seinen Hund haben wir gesehen."),
    ];
    let mut pass = 0;
    for (input, expected) in cases {
        let r = claude::check(&key, &model, input, "auto", None).await.expect("request failed");
        let mut out = input.to_string();
        for i in &r.issues {
            if let Some(pos) = out.find(&i.original) {
                out.replace_range(pos..pos + i.original.len(), &i.replacement);
            }
        }
        if out == expected { pass += 1 } else { println!("FAIL: {input}\n  got:      {out}\n  expected: {expected}"); }
    }
    println!("{model}: {pass}/{} passed", cases.len());
}
