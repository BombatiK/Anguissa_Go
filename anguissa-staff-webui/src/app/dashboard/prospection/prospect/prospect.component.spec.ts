import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ClientProspectionComponent } from './prospect.component';

describe('ClientProspectionComponent', () => {
  let component: ClientProspectionComponent;
  let fixture: ComponentFixture<ClientProspectionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientProspectionComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ClientProspectionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
