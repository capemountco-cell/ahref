import SwiftUI

@main
struct RankscopeApp: App {
    @StateObject private var app = AppModel()

    var body: some Scene {
        WindowGroup {
            NavigationStack(path: $app.path) {
                SearchScreen()
                    .navigationDestination(for: Destination.self) { d in
                        ReportScreen(destination: d)
                    }
            }
            .environmentObject(app)
            .tint(.white)
            .preferredColorScheme(.dark)
        }
    }
}

/// Owns the loader for one pushed screen so it survives view updates.
struct ReportScreen: View {
    let destination: Destination
    @EnvironmentObject private var app: AppModel
    @State private var box: ReportLoaderBox?

    var body: some View {
        Group {
            switch box {
            case let .some(.site(loader)):
                if case let .site(domain, code) = destination {
                    SiteScreen(domain: domain, country: Countries.byCode(code), loader: loader)
                }
            case let .some(.keyword(loader)):
                if case let .keyword(keyword, code) = destination {
                    KeywordScreen(keyword: keyword, country: Countries.byCode(code), loader: loader)
                }
            case .none:
                Theme.background.ignoresSafeArea()
            }
        }
        .onAppear { if box == nil { box = app.loader(for: destination) } }
    }
}
